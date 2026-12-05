alter table public.tenant_visitors
  add column if not exists pass_token_hash text unique,
  add column if not exists verification_code_hash text,
  add column if not exists pass_expires_at timestamptz,
  add column if not exists verification_attempts integer not null default 0,
  add column if not exists verification_locked_until timestamptz,
  add column if not exists pass_verified_at timestamptz;

alter table public.tenant_visitors
  add constraint tenant_visitors_pass_credentials_pair
  check (
    (pass_token_hash is null and verification_code_hash is null and pass_expires_at is null)
    or (pass_token_hash is not null and verification_code_hash is not null and pass_expires_at is not null)
  );

alter table public.tenant_visitors
  add constraint tenant_visitors_verification_attempts_valid
  check (verification_attempts between 0 and 5);

drop function if exists public.register_tenant_visitor(text, text, text, text, date, time, time, text);

create function public.register_tenant_visitor(
  p_visitor_name text,
  p_visitor_email text,
  p_visitor_phone text,
  p_visitor_company text,
  p_visit_date date,
  p_starts_at time,
  p_ends_at time,
  p_purpose text default null,
  p_pass_token text default null,
  p_verification_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_organization_id uuid;
  v_branch_id uuid;
  v_host_name text;
  v_host_email text;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_visitor_id uuid;
  v_pass_token text := lower(btrim(coalesce(p_pass_token, '')));
  v_verification_code text := btrim(coalesce(p_verification_code, ''));
  v_pass_expires_at timestamptz;
  v_today date := (now() at time zone 'Africa/Johannesburg')::date;
begin
  if v_user_id is null then raise exception 'Sign in before pre-registering a visitor.'; end if;
  if length(btrim(coalesce(p_visitor_name, ''))) < 2
    or length(coalesce(p_visitor_name, '')) > 160
    or length(coalesce(p_visitor_email, '')) > 254
    or (nullif(btrim(p_visitor_email), '') is not null
      and btrim(p_visitor_email) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
    or length(coalesce(p_visitor_phone, '')) > 40
    or length(coalesce(p_visitor_company, '')) > 160
    or length(coalesce(p_purpose, '')) > 500 then
    raise exception 'Check the visitor details and keep them within the allowed lengths.';
  end if;
  if v_pass_token !~ '^[0-9a-f]{64}$' or v_verification_code !~ '^[0-9]{6}$' then
    raise exception 'A valid visitor QR pass and six-digit verification code are required.';
  end if;
  if p_visit_date is null or p_visit_date < v_today
    or p_visit_date > v_today + 90
    or p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'Choose a valid visit date and time within the next 90 days.';
  end if;

  select member.organization_id, member.branch_id,
         coalesce(nullif(btrim(profile.full_name), ''), profile.email), profile.email
    into v_organization_id, v_branch_id, v_host_name, v_host_email
  from public.organization_members member
  join public.profiles profile on profile.id = member.user_id
  where member.user_id = v_user_id and member.status = 'active'
  limit 1;
  if v_organization_id is null or v_branch_id is null then
    raise exception 'An active organization membership with a branch is required.';
  end if;

  v_starts_at := (p_visit_date + p_starts_at) at time zone 'Africa/Johannesburg';
  v_ends_at := (p_visit_date + p_ends_at) at time zone 'Africa/Johannesburg';
  if p_visit_date = v_today and v_starts_at <= now() then
    raise exception 'The visitor arrival time must be in the future.';
  end if;
  v_pass_expires_at := v_ends_at + interval '2 hours';

  insert into public.tenant_visitors (
    branch_id, organization_id, host_user_id, host_name, host_email,
    visitor_name, visitor_email, visitor_phone, visitor_company, purpose,
    visit_date, starts_at, ends_at, registered_by,
    pass_token_hash, verification_code_hash, pass_expires_at
  ) values (
    v_branch_id, v_organization_id, v_user_id, v_host_name, v_host_email,
    btrim(p_visitor_name), nullif(lower(btrim(p_visitor_email)), ''),
    nullif(btrim(p_visitor_phone), ''), nullif(btrim(p_visitor_company), ''),
    nullif(btrim(p_purpose), ''), p_visit_date, v_starts_at, v_ends_at, v_user_id,
    md5(v_pass_token), md5(v_pass_token || ':' || v_verification_code), v_pass_expires_at
  ) returning id into v_visitor_id;

  insert into public.notifications (profile_id, title, body, url)
  select distinct assignment.user_id,
    'Visitor pre-registered',
    btrim(p_visitor_name) || ' · ' || v_host_name || ' · ' || to_char(p_visit_date, 'DD Mon YYYY'),
    '/reception?view=visitors'
  from public.user_roles assignment
  where assignment.role::text in ('branch_receptionist', 'branch_manager', 'community_manager')
    and assignment.branch_id in (v_branch_id, public.parent_branch_id(v_branch_id))
  on conflict do nothing;

  return jsonb_build_object(
    'id', v_visitor_id,
    'status', 'registered',
    'pass_token', v_pass_token,
    'verification_code', v_verification_code,
    'pass_expires_at', v_pass_expires_at
  );
end;
$$;

revoke all on function public.register_tenant_visitor(text, text, text, text, date, time, time, text, text, text)
  from public, anon;
grant execute on function public.register_tenant_visitor(text, text, text, text, date, time, time, text, text, text)
  to authenticated;

drop function public.list_reception_visitors(uuid, date, date);

create function public.list_reception_visitors(
  p_branch_id uuid default null,
  p_from date default current_date,
  p_to date default current_date + 30
)
returns table (
  id uuid,
  branch_id uuid,
  organization_id uuid,
  visitor_name text,
  visitor_email text,
  visitor_phone text,
  visitor_company text,
  purpose text,
  visit_date date,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  host_name text,
  host_email text,
  organization_name text,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  has_pass boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_organization_id uuid;
  v_branch_id uuid;
  v_staff_scope boolean := false;
begin
  if v_user_id is null then raise exception 'Sign in to view visitors.'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 90 then
    raise exception 'Choose a visitor date range of up to 90 days.';
  end if;

  if p_branch_id is not null and public.can_access_reception_branch(v_user_id, p_branch_id) then
    v_staff_scope := true;
    v_branch_id := p_branch_id;
  else
    select member.organization_id, member.branch_id
      into v_organization_id, v_branch_id
    from public.organization_members member
    where member.user_id = v_user_id and member.status = 'active'
    limit 1;
    if v_organization_id is null then raise exception 'You cannot view visitors for this branch.'; end if;
    if p_branch_id is not null and p_branch_id is distinct from v_branch_id then
      raise exception 'You can only view visitors for your organization branch.';
    end if;
  end if;

  return query
  select visitor.id, visitor.branch_id, visitor.organization_id, visitor.visitor_name,
         visitor.visitor_email, visitor.visitor_phone, visitor.visitor_company, visitor.purpose,
         visitor.visit_date, visitor.starts_at, visitor.ends_at, visitor.status,
         visitor.host_name, visitor.host_email, organization.name,
         visitor.checked_in_at, visitor.checked_out_at, visitor.pass_token_hash is not null
  from public.tenant_visitors visitor
  left join public.organizations organization on organization.id = visitor.organization_id
  where visitor.visit_date between p_from and p_to
    and (
      (v_staff_scope and visitor.branch_id = v_branch_id)
      or (not v_staff_scope and visitor.organization_id = v_organization_id)
    )
  order by visitor.starts_at;
end;
$$;

revoke all on function public.list_reception_visitors(uuid, date, date) from public, anon;
grant execute on function public.list_reception_visitors(uuid, date, date) to authenticated;

create or replace function public.get_public_visitor_pass(p_pass_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'visitor_name', visitor.visitor_name,
    'visitor_company', visitor.visitor_company,
    'visit_date', visitor.visit_date,
    'starts_at', visitor.starts_at,
    'ends_at', visitor.ends_at,
    'host_name', visitor.host_name,
    'branch_name', branch.name
  )
  from public.tenant_visitors visitor
  join public.branches branch on branch.id = visitor.branch_id
  where p_pass_token ~* '^[0-9a-f]{64}$'
    and visitor.pass_token_hash = md5(lower(btrim(p_pass_token)))
    and visitor.status = 'registered'
    and visitor.pass_expires_at > now();
$$;

revoke all on function public.get_public_visitor_pass(text) from public;
grant execute on function public.get_public_visitor_pass(text) to anon, authenticated;

create or replace function public.lookup_reception_visitor_pass(p_pass_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_visitor public.tenant_visitors%rowtype;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Sign in before verifying a visitor pass.'; end if;
  if p_pass_token !~* '^[0-9a-f]{64}$' then raise exception 'This visitor pass is invalid.'; end if;

  select * into v_visitor
  from public.tenant_visitors visitor
  where visitor.pass_token_hash = md5(lower(btrim(p_pass_token)));
  if not found or v_visitor.status <> 'registered' or v_visitor.pass_expires_at <= now()
    or v_visitor.visit_date <> (now() at time zone 'Africa/Johannesburg')::date then
    raise exception 'This visitor pass is not active for today.';
  end if;
  if not public.can_access_reception_branch(v_user_id, v_visitor.branch_id) then
    raise exception 'Reception access is required for this visitor.';
  end if;

  return jsonb_build_object(
    'id', v_visitor.id,
    'visitor_name', v_visitor.visitor_name,
    'visitor_company', v_visitor.visitor_company,
    'visit_date', v_visitor.visit_date,
    'starts_at', v_visitor.starts_at,
    'ends_at', v_visitor.ends_at,
    'host_name', v_visitor.host_name,
    'visitor_email', v_visitor.visitor_email,
    'visitor_phone', v_visitor.visitor_phone,
    'purpose', v_visitor.purpose
  );
end;
$$;

revoke all on function public.lookup_reception_visitor_pass(text) from public, anon;
grant execute on function public.lookup_reception_visitor_pass(text) to authenticated;

create or replace function public.verify_reception_visitor_pass(
  p_pass_token text,
  p_verification_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visitor public.tenant_visitors%rowtype;
  v_user_id uuid := auth.uid();
  v_verification_code text := btrim(coalesce(p_verification_code, ''));
begin
  if v_user_id is null then raise exception 'Sign in before verifying a visitor pass.'; end if;
  if p_pass_token !~* '^[0-9a-f]{64}$' then raise exception 'This visitor pass is invalid.'; end if;

  select * into v_visitor
  from public.tenant_visitors visitor
  where visitor.pass_token_hash = md5(lower(btrim(p_pass_token)))
  for update;
  if not found or v_visitor.status <> 'registered' or v_visitor.pass_expires_at <= now()
    or v_visitor.visit_date <> (now() at time zone 'Africa/Johannesburg')::date then
    raise exception 'This visitor pass is not active for today.';
  end if;
  if not public.can_access_reception_branch(v_user_id, v_visitor.branch_id) then
    raise exception 'Reception access is required for this visitor.';
  end if;
  if v_visitor.verification_locked_until > now() then
    return jsonb_build_object('verified', false, 'error', 'Too many incorrect codes. Try again later.');
  end if;

  if v_verification_code !~ '^[0-9]{6}$'
    or md5(lower(btrim(p_pass_token)) || ':' || v_verification_code) <> v_visitor.verification_code_hash then
    update public.tenant_visitors
    set verification_attempts = least(verification_attempts + 1, 5),
        verification_locked_until = case
          when verification_attempts + 1 >= 5 then now() + interval '15 minutes'
          else verification_locked_until
        end,
        updated_at = now()
    where id = v_visitor.id;
    return jsonb_build_object(
      'verified', false,
      'error', case when v_visitor.verification_attempts + 1 >= 5
        then 'Too many incorrect codes. This pass is temporarily locked.'
        else 'The six-digit code does not match this visitor pass.' end
    );
  end if;

  update public.tenant_visitors
  set status = 'checked_in',
      checked_in_at = now(),
      checked_in_by = v_user_id,
      pass_verified_at = now(),
      verification_attempts = 0,
      verification_locked_until = null,
      updated_at = now()
  where id = v_visitor.id;

  if v_visitor.host_user_id is not null then
    insert into public.notifications (profile_id, title, body, url)
    values (
      v_visitor.host_user_id,
      'Your visitor has arrived',
      v_visitor.visitor_name || ' has checked in at reception.',
      '/reception?view=visitors'
    );
  end if;

  return jsonb_build_object(
    'verified', true,
    'visitor_name', v_visitor.visitor_name,
    'visitor_company', v_visitor.visitor_company,
    'host_name', v_visitor.host_name,
    'visitor_email', v_visitor.visitor_email,
    'visitor_phone', v_visitor.visitor_phone,
    'purpose', v_visitor.purpose
  );
end;
$$;

revoke all on function public.verify_reception_visitor_pass(text, text) from public, anon;
grant execute on function public.verify_reception_visitor_pass(text, text) to authenticated;

create or replace function public.guard_reception_visitor_pass_checkin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'registered'
    and new.status = 'checked_in'
    and old.pass_token_hash is not null
    and new.pass_verified_at is null then
    raise exception 'Verify the visitor QR pass and six-digit code before check-in.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_reception_visitor_pass_checkin on public.tenant_visitors;
create trigger trg_guard_reception_visitor_pass_checkin
before update of status on public.tenant_visitors
for each row execute function public.guard_reception_visitor_pass_checkin();

create or replace function public.get_visitor_pass_email_details(
  p_visitor_id uuid,
  p_pass_token text,
  p_verification_code text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_visitor public.tenant_visitors%rowtype;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Sign in to deliver this visitor pass.'; end if;
  select * into v_visitor
  from public.tenant_visitors visitor
  where visitor.id = p_visitor_id;
  if not found or v_visitor.host_user_id is distinct from v_user_id then
    raise exception 'You cannot deliver this visitor pass.';
  end if;
  if v_visitor.status <> 'registered'
    or v_visitor.pass_expires_at <= now()
    or v_visitor.pass_token_hash <> md5(lower(btrim(coalesce(p_pass_token, ''))))
    or v_visitor.verification_code_hash <> md5(lower(btrim(coalesce(p_pass_token, ''))) || ':' || coalesce(p_verification_code, '')) then
    raise exception 'The visitor pass is invalid or has expired.';
  end if;
  if v_visitor.visitor_email is null then raise exception 'This visitor does not have an email address.'; end if;

  return jsonb_build_object(
    'recipient_email', v_visitor.visitor_email,
    'visitor_name', v_visitor.visitor_name,
    'branch_name', (select branch.name from public.branches branch where branch.id = v_visitor.branch_id),
    'host_name', v_visitor.host_name,
    'visit_date', v_visitor.visit_date,
    'starts_at', v_visitor.starts_at,
    'ends_at', v_visitor.ends_at
  );
end;
$$;

revoke all on function public.get_visitor_pass_email_details(uuid, text, text) from public, anon;
grant execute on function public.get_visitor_pass_email_details(uuid, text, text) to authenticated;
