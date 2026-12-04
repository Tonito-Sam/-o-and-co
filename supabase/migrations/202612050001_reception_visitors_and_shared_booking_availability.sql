create or replace function public.can_access_reception_branch(_user_id uuid, _branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select _branch_id is not null and (
    public.is_platform_admin(_user_id)
    or public.has_role(_user_id, 'group_admin')
    or public.has_role(_user_id, 'group_ceo')
    or public.is_branch_manager(_user_id, _branch_id)
    or exists (
      select 1
      from public.user_roles assignment
      where assignment.user_id = _user_id
        and assignment.role::text = 'branch_receptionist'
        and assignment.branch_id in (_branch_id, public.parent_branch_id(_branch_id))
    )
  );
$$;

revoke all on function public.can_access_reception_branch(uuid, uuid) from public, anon;
grant execute on function public.can_access_reception_branch(uuid, uuid) to authenticated;

create table if not exists public.tenant_visitors (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  organization_id uuid references public.organizations(id) on delete set null,
  host_user_id uuid references public.profiles(id) on delete set null,
  host_name text not null,
  host_email text,
  visitor_name text not null,
  visitor_email text,
  visitor_phone text,
  visitor_company text,
  purpose text,
  visit_date date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'registered'
    check (status in ('registered', 'checked_in', 'checked_out', 'cancelled')),
  registered_by uuid not null references auth.users(id) on delete restrict,
  checked_in_at timestamptz,
  checked_in_by uuid references auth.users(id) on delete set null,
  checked_out_at timestamptz,
  checked_out_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_visitors_valid_window check (ends_at > starts_at),
  constraint tenant_visitors_name_length check (
    length(btrim(visitor_name)) between 2 and 160
    and length(btrim(host_name)) between 2 and 160
  )
);

create index if not exists idx_tenant_visitors_branch_date
  on public.tenant_visitors(branch_id, visit_date, starts_at);
create index if not exists idx_tenant_visitors_organization_date
  on public.tenant_visitors(organization_id, visit_date, starts_at)
  where organization_id is not null;

alter table public.tenant_visitors enable row level security;
revoke all on public.tenant_visitors from anon, authenticated;
grant select, insert, update on public.tenant_visitors to service_role;

create or replace function public.register_tenant_visitor(
  p_visitor_name text,
  p_visitor_email text,
  p_visitor_phone text,
  p_visitor_company text,
  p_visit_date date,
  p_starts_at time,
  p_ends_at time,
  p_purpose text default null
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
  if p_visit_date is null or p_visit_date < current_date
    or p_visit_date > current_date + 90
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
  if p_visit_date = current_date then
    v_starts_at := (p_visit_date + p_starts_at) at time zone 'Africa/Johannesburg';
    v_ends_at := (p_visit_date + p_ends_at) at time zone 'Africa/Johannesburg';
    if v_starts_at <= now() then raise exception 'The visitor arrival time must be in the future.'; end if;
  else
    v_starts_at := (p_visit_date + p_starts_at) at time zone 'Africa/Johannesburg';
    v_ends_at := (p_visit_date + p_ends_at) at time zone 'Africa/Johannesburg';
  end if;

  insert into public.tenant_visitors (
    branch_id, organization_id, host_user_id, host_name, host_email,
    visitor_name, visitor_email, visitor_phone, visitor_company, purpose,
    visit_date, starts_at, ends_at, registered_by
  ) values (
    v_branch_id, v_organization_id, v_user_id, v_host_name, v_host_email,
    btrim(p_visitor_name), nullif(lower(btrim(p_visitor_email)), ''),
    nullif(btrim(p_visitor_phone), ''), nullif(btrim(p_visitor_company), ''),
    nullif(btrim(p_purpose), ''), p_visit_date, v_starts_at, v_ends_at, v_user_id
  ) returning id into v_visitor_id;

  insert into public.notifications (profile_id, title, body, url)
  select distinct assignment.user_id,
    'Visitor pre-registered',
    btrim(p_visitor_name) || ' · ' || v_host_name || ' · ' || to_char(p_visit_date, 'DD Mon YYYY'),
    '/reception'
  from public.user_roles assignment
  where assignment.role::text in ('branch_receptionist', 'branch_manager', 'community_manager')
    and assignment.branch_id in (v_branch_id, public.parent_branch_id(v_branch_id))
  on conflict do nothing;

  return jsonb_build_object('id', v_visitor_id, 'status', 'registered');
end;
$$;

revoke all on function public.register_tenant_visitor(text, text, text, text, date, time, time, text)
  from public, anon;
grant execute on function public.register_tenant_visitor(text, text, text, text, date, time, time, text)
  to authenticated;

create or replace function public.register_reception_walk_in(
  p_branch_id uuid,
  p_visitor_name text,
  p_visitor_email text default null,
  p_visitor_phone text default null,
  p_visitor_company text default null,
  p_host_name text default null,
  p_host_email text default null,
  p_purpose text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_host_user_id uuid;
  v_organization_id uuid;
  v_host_name text;
  v_host_email text;
  v_visitor_id uuid;
  v_starts_at timestamptz := now();
  v_ends_at timestamptz := now() + interval '8 hours';
begin
  if v_user_id is null or not public.can_access_reception_branch(v_user_id, p_branch_id) then
    raise exception 'Reception access is required for this branch.';
  end if;
  if not exists (select 1 from public.branches where id = p_branch_id and status = 'live') then
    raise exception 'Choose an active branch.';
  end if;
  if length(btrim(coalesce(p_visitor_name, ''))) < 2
    or length(coalesce(p_visitor_name, '')) > 160
    or length(coalesce(p_visitor_email, '')) > 254
    or (nullif(btrim(p_visitor_email), '') is not null
      and btrim(p_visitor_email) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
    or length(coalesce(p_visitor_phone, '')) > 40
    or length(coalesce(p_visitor_company, '')) > 160
    or length(coalesce(p_host_name, '')) > 160
    or length(coalesce(p_host_email, '')) > 254
    or (nullif(btrim(p_host_email), '') is not null
      and btrim(p_host_email) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
    or length(coalesce(p_purpose, '')) > 500 then
    raise exception 'Check the visitor details and keep them within the allowed lengths.';
  end if;

  if nullif(btrim(p_host_email), '') is not null then
    select profile.id, member.organization_id,
           coalesce(nullif(btrim(profile.full_name), ''), profile.email), profile.email
      into v_host_user_id, v_organization_id, v_host_name, v_host_email
    from public.profiles profile
    join public.organization_members member
      on member.user_id = profile.id and member.status = 'active' and member.branch_id = p_branch_id
    where lower(profile.email) = lower(btrim(p_host_email))
    order by member.joined_at
    limit 1;
  end if;

  v_host_name := coalesce(nullif(btrim(p_host_name), ''), v_host_name, 'Reception walk-in');
  v_host_email := coalesce(nullif(lower(btrim(p_host_email)), ''), v_host_email);
  insert into public.tenant_visitors (
    branch_id, organization_id, host_user_id, host_name, host_email,
    visitor_name, visitor_email, visitor_phone, visitor_company, purpose,
    visit_date, starts_at, ends_at, status, registered_by, checked_in_at, checked_in_by
  ) values (
    p_branch_id, v_organization_id, v_host_user_id, v_host_name, v_host_email,
    btrim(p_visitor_name), nullif(lower(btrim(p_visitor_email)), ''),
    nullif(btrim(p_visitor_phone), ''), nullif(btrim(p_visitor_company), ''),
    nullif(btrim(p_purpose), ''), current_date, v_starts_at, v_ends_at,
    'checked_in', v_user_id, v_starts_at, v_user_id
  ) returning id into v_visitor_id;

  if v_host_user_id is not null then
    insert into public.notifications (profile_id, title, body, url)
    values (
      v_host_user_id,
      'Your visitor has arrived',
      btrim(p_visitor_name) || ' has checked in at reception.',
      '/reception'
    );
  end if;

  return jsonb_build_object('id', v_visitor_id, 'status', 'checked_in');
end;
$$;

revoke all on function public.register_reception_walk_in(uuid, text, text, text, text, text, text, text)
  from public, anon;
grant execute on function public.register_reception_walk_in(uuid, text, text, text, text, text, text, text)
  to authenticated;

create or replace function public.list_reception_visitors(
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
  checked_out_at timestamptz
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
         visitor.checked_in_at, visitor.checked_out_at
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

create or replace function public.update_reception_visitor_status(p_visitor_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_visitor public.tenant_visitors%rowtype;
begin
  if v_user_id is null then raise exception 'Sign in before updating visitor status.'; end if;
  if p_action not in ('check_in', 'check_out', 'cancel') then
    raise exception 'Choose a valid visitor action.';
  end if;

  select * into v_visitor
  from public.tenant_visitors
  where id = p_visitor_id
  for update;
  if not found then raise exception 'Visitor record not found.'; end if;
  if not public.can_access_reception_branch(v_user_id, v_visitor.branch_id) then
    raise exception 'Reception access is required for this branch.';
  end if;

  if p_action = 'check_in' then
    if v_visitor.status <> 'registered' or v_visitor.visit_date <> current_date then
      raise exception 'Only a visitor registered for today can be checked in.';
    end if;
    update public.tenant_visitors
      set status = 'checked_in', checked_in_at = now(), checked_in_by = v_user_id, updated_at = now()
      where id = p_visitor_id;
    if v_visitor.host_user_id is not null then
      insert into public.notifications (profile_id, title, body, url)
      values (
        v_visitor.host_user_id,
        'Your visitor has arrived',
        v_visitor.visitor_name || ' has checked in at reception.',
        '/reception'
      );
    end if;
  elsif p_action = 'check_out' then
    if v_visitor.status <> 'checked_in' then raise exception 'Only checked-in visitors can be checked out.'; end if;
    update public.tenant_visitors
      set status = 'checked_out', checked_out_at = now(), checked_out_by = v_user_id, updated_at = now()
      where id = p_visitor_id;
  else
    if v_visitor.status <> 'registered' then raise exception 'Only registered visitors can be cancelled.'; end if;
    update public.tenant_visitors
      set status = 'cancelled', updated_at = now()
      where id = p_visitor_id;
  end if;

  return jsonb_build_object('id', p_visitor_id, 'status',
    case p_action when 'check_in' then 'checked_in' when 'check_out' then 'checked_out' else 'cancelled' end);
end;
$$;

revoke all on function public.update_reception_visitor_status(uuid, text) from public, anon;
grant execute on function public.update_reception_visitor_status(uuid, text) to authenticated;

create or replace function public.get_reception_schedule(
  p_branch_id uuid,
  p_from date default current_date,
  p_to date default current_date + 30
)
returns table (
  source text,
  booking_id uuid,
  reference text,
  branch_name text,
  space_name text,
  category text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  organization_name text,
  contact_name text,
  guests integer,
  all_day boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_from timestamptz;
  v_to timestamptz;
begin
  if auth.uid() is null or not public.can_access_reception_branch(auth.uid(), p_branch_id) then
    raise exception 'Reception access is required for this branch schedule.';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 90 then
    raise exception 'Choose a booking date range of up to 90 days.';
  end if;
  v_from := p_from::timestamp at time zone 'Africa/Johannesburg';
  v_to := (p_to + 1)::timestamp at time zone 'Africa/Johannesburg';

  return query
  select 'public_request'::text, booking.id, booking.request_reference, branch.name,
         coalesce(space.name, booking.space_name), space.category, booking.starts_at, booking.ends_at,
         coalesce(booking.request_status, booking.status::text), lead.company_name, lead.contact_name,
         booking.guests,
         coalesce(space.category = 'office'
           and booking.ends_at - booking.starts_at between interval '23 hours' and interval '24 hours', false)
  from public.bookings booking
  join public.branches branch on branch.id = booking.branch_id
  left join public.facility_spaces space on space.id = booking.facility_space_id
  left join public.leads lead on lead.id = booking.lead_id
  where booking.branch_id = p_branch_id
    and booking.starts_at < v_to and booking.ends_at > v_from
    and (
      booking.request_status in ('pending_review', 'quoted', 'invoice_sent', 'confirmed')
      or (booking.request_status is null and booking.status::text in ('held', 'confirmed'))
    )

  union all

  select 'facility_space'::text, booking.id, null::text, branch.name, space.name, space.category,
         booking.starts_at, booking.ends_at, booking.status::text, organization.name, profile.full_name,
         booking.quantity,
         coalesce(space.category = 'office'
           and booking.ends_at - booking.starts_at between interval '23 hours' and interval '24 hours', false)
  from public.branch_resource_bookings booking
  join public.branches branch on branch.id = booking.branch_id
  join public.facility_spaces space on space.id = booking.facility_space_id
  left join public.organizations organization on organization.id = booking.organization_id
  left join public.profiles profile on profile.id = booking.booked_by
  where booking.branch_id = p_branch_id
    and booking.facility_space_id is not null
    and booking.status::text in ('requested', 'quoted', 'confirmed')
    and booking.starts_at < v_to and booking.ends_at > v_from

  union all

  select 'office'::text, booking.id, null::text, branch.name, office.name, 'office'::text,
         booking.starts_at, booking.ends_at, booking.status::text, organization.name, profile.full_name,
         booking.quantity,
         coalesce(booking.ends_at - booking.starts_at between interval '23 hours' and interval '24 hours', false)
  from public.branch_resource_bookings booking
  join public.branches branch on branch.id = booking.branch_id
  join public.branch_offices office on office.id = booking.office_id
  left join public.organizations organization on organization.id = booking.organization_id
  left join public.profiles profile on profile.id = booking.booked_by
  where booking.branch_id = p_branch_id
    and booking.status::text in ('requested', 'quoted', 'confirmed')
    and booking.starts_at < v_to and booking.ends_at > v_from

  union all

  select 'room'::text, booking.id, null::text, branch.name, room.name, room.kind::text,
         booking.starts_at, booking.ends_at, booking.status::text, organization.name, profile.full_name,
         booking.guests,
         false
  from public.bookings booking
  join public.branches branch on branch.id = booking.branch_id
  join public.rooms room on room.id = booking.room_id
  left join public.profiles profile on profile.id = booking.booked_by
  left join lateral (
    select member.organization_id
    from public.organization_members member
    where member.user_id = booking.booked_by and member.status = 'active'
    limit 1
  ) membership on true
  left join public.organizations organization on organization.id = membership.organization_id
  where booking.branch_id = p_branch_id
    and booking.status::text in ('held', 'confirmed')
    and booking.starts_at < v_to and booking.ends_at > v_from
  order by 7;
end;
$$;

revoke all on function public.get_reception_schedule(uuid, date, date) from public, anon;
grant execute on function public.get_reception_schedule(uuid, date, date) to authenticated;

create or replace function public.guard_public_facility_space_booking()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category text;
  v_local_start timestamp;
  v_local_end timestamp;
begin
  if new.facility_space_id is null then
    return new;
  end if;
  if new.facility_space_id is not distinct from old.facility_space_id
    and new.starts_at is not distinct from old.starts_at
    and new.ends_at is not distinct from old.ends_at then
    return new;
  end if;

  select category into v_category
  from public.facility_spaces
  where id = new.facility_space_id
  for update;
  if not found then raise exception 'Choose a valid facility space.'; end if;

  if v_category = 'office' and new.space_name not ilike 'Tour · %' then
    v_local_start := new.starts_at at time zone 'Africa/Johannesburg';
    v_local_end := new.ends_at at time zone 'Africa/Johannesburg';
    if v_local_start::time <> time '00:00'
      or v_local_end::date <> v_local_start::date
      or v_local_end::time < time '23:59' then
      raise exception 'Office requests must reserve the full day.';
    end if;
  end if;

  if exists (
    select 1 from public.branch_resource_bookings resource_booking
    where resource_booking.facility_space_id = new.facility_space_id
      and resource_booking.status::text in ('requested', 'quoted', 'confirmed')
      and resource_booking.starts_at < new.ends_at
      and resource_booking.ends_at > new.starts_at
  ) then
    raise exception 'That space is already requested or booked for the selected time.';
  end if;
  if exists (
    select 1 from public.bookings booking
    where booking.id <> new.id
      and booking.facility_space_id = new.facility_space_id
      and booking.starts_at < new.ends_at
      and booking.ends_at > new.starts_at
      and (
        booking.request_status in ('pending_review', 'quoted', 'invoice_sent', 'confirmed')
        or (booking.request_status is null and booking.status::text in ('held', 'confirmed'))
      )
  ) then
    raise exception 'That space is already requested or booked for the selected time.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_public_facility_space_booking on public.bookings;
create trigger trg_guard_public_facility_space_booking
before update of facility_space_id, starts_at, ends_at on public.bookings
for each row execute function public.guard_public_facility_space_booking();

create or replace function public.guard_resource_facility_space_conflict()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.facility_space_id is null or new.status::text not in ('requested', 'quoted', 'confirmed') then
    return new;
  end if;
  perform 1 from public.facility_spaces where id = new.facility_space_id for update;
  if exists (
    select 1 from public.bookings booking
    where booking.facility_space_id = new.facility_space_id
      and booking.starts_at < new.ends_at
      and booking.ends_at > new.starts_at
      and (
        booking.request_status in ('pending_review', 'quoted', 'invoice_sent', 'confirmed')
        or (booking.request_status is null and booking.status::text in ('held', 'confirmed'))
      )
  ) then
    raise exception 'That space is already requested or booked for the selected time.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_resource_facility_space_conflict on public.branch_resource_bookings;
create trigger trg_guard_resource_facility_space_conflict
before insert on public.branch_resource_bookings
for each row execute function public.guard_resource_facility_space_conflict();

create or replace function public.get_public_facility_space_availability(
  p_space_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (starts_at timestamptz, ends_at timestamptz, status text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '31 days' then
    raise exception 'Choose an availability window of up to 31 days.';
  end if;
  if not exists (
    select 1
    from public.facility_spaces space
    join public.branches branch on branch.id = space.branch_id
    where space.id = p_space_id and branch.status = 'live'
      and (
        (space.status = 'shared' and (space.category = 'meeting_room' or space.is_bookable))
        or (space.status = 'vacant' and space.category = 'office')
      )
  ) then
    raise exception 'That space is not available for public requests.';
  end if;

  return query
  select booking.starts_at, booking.ends_at,
         case booking.request_status
           when 'pending_review' then 'requested'
           when 'quoted' then 'quoted'
           else 'confirmed'
         end::text
  from public.bookings booking
  where booking.facility_space_id = p_space_id
    and booking.starts_at < p_to and booking.ends_at > p_from
    and (
      booking.request_status in ('pending_review', 'quoted', 'invoice_sent', 'confirmed')
      or (booking.request_status is null and booking.status::text in ('held', 'confirmed'))
    )
  union all
  select booking.starts_at, booking.ends_at, booking.status::text
  from public.branch_resource_bookings booking
  where booking.facility_space_id = p_space_id
    and booking.status::text in ('requested', 'quoted', 'confirmed')
    and booking.starts_at < p_to and booking.ends_at > p_from
  order by 1;
end;
$$;

revoke all on function public.get_public_facility_space_availability(uuid, timestamptz, timestamptz)
  from public;
grant execute on function public.get_public_facility_space_availability(uuid, timestamptz, timestamptz)
  to anon, authenticated;

create or replace function public.get_facility_space_availability(
  p_space_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (starts_at timestamptz, ends_at timestamptz, status text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.organization_members
    where user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'An active organization membership is required.';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '8 days' then
    raise exception 'Choose an availability window of up to 7 days.';
  end if;
  if not exists (
    select 1 from public.facility_spaces
    where id = p_space_id and is_bookable and status = 'shared'
  ) then
    raise exception 'That room is not available for booking.';
  end if;

  return query
  select booking.starts_at, booking.ends_at,
         case booking.request_status
           when 'pending_review' then 'requested'
           when 'quoted' then 'quoted'
           else 'confirmed'
         end::text
  from public.bookings booking
  where booking.facility_space_id = p_space_id
    and booking.starts_at < p_to and booking.ends_at > p_from
    and (
      booking.request_status in ('pending_review', 'quoted', 'invoice_sent', 'confirmed')
      or (booking.request_status is null and booking.status::text in ('held', 'confirmed'))
    )
  union all
  select booking.starts_at, booking.ends_at, booking.status::text
  from public.branch_resource_bookings booking
  where booking.facility_space_id = p_space_id
    and booking.status::text in ('requested', 'quoted', 'confirmed')
    and booking.starts_at < p_to and booking.ends_at > p_from
  order by 1;
end;
$$;

revoke all on function public.get_facility_space_availability(uuid, timestamptz, timestamptz)
  from public;
grant execute on function public.get_facility_space_availability(uuid, timestamptz, timestamptz)
  to authenticated;

create or replace function public.get_room_availability(
  p_room_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (starts_at timestamptz, ends_at timestamptz, status text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.organization_members
    where user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'An active organization membership is required.';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '8 days' then
    raise exception 'Choose an availability window of up to 7 days.';
  end if;
  if not exists (select 1 from public.rooms where id = p_room_id and is_active) then
    raise exception 'That room is not available for booking.';
  end if;

  return query
  select booking.starts_at, booking.ends_at,
         case booking.status::text
           when 'held' then 'requested'
           else booking.status::text
         end
  from public.bookings booking
  where booking.room_id = p_room_id
    and booking.status::text in ('held', 'confirmed')
    and booking.starts_at < p_to and booking.ends_at > p_from
  order by booking.starts_at;
end;
$$;

revoke all on function public.get_room_availability(uuid, timestamptz, timestamptz) from public;
grant execute on function public.get_room_availability(uuid, timestamptz, timestamptz) to authenticated;

create or replace function public.issue_one_off_booking_invoice(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking record;
  v_invoice_id uuid := gen_random_uuid();
  v_invoice_reference text := 'OCO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  v_due_at date := current_date + 7;
  v_payload jsonb;
  v_email_token text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  if auth.uid() is null then raise exception 'Sign in before issuing this invoice.'; end if;

  select request.*, lead.contact_name, lead.company_name, lead.contact_email, branch.name as branch_name
  into v_booking
  from public.bookings request
  join public.leads lead on lead.id = request.lead_id
  join public.branches branch on branch.id = request.branch_id
  where request.id = p_booking_id and request.request_status = 'quoted'
  for update of request;
  if not found then raise exception 'This request is no longer awaiting invoicing.'; end if;
  if not (
    public.has_role(auth.uid(), 'finance')
    or public.has_role(auth.uid(), 'group_ceo')
    or public.is_platform_admin(auth.uid())
    or public.is_global_crm_staff(auth.uid())
    or public.is_branch_manager(auth.uid(), v_booking.branch_id)
  ) then raise exception 'You cannot issue invoices for this branch.'; end if;

  insert into public.invoices (id, reference, booking_id, amount_zar, status, issued_at, due_at, metadata)
  values (
    v_invoice_id, v_invoice_reference, p_booking_id, v_booking.quote_amount_zar, 'sent', current_date, v_due_at,
    jsonb_build_object(
      'kind', 'one_off_booking', 'lead_id', v_booking.lead_id, 'branch_id', v_booking.branch_id,
      'request_reference', v_booking.request_reference, 'space_name', v_booking.space_name,
      'guests', v_booking.guests, 'quote_notes', v_booking.quote_notes
    )
  );

  update public.bookings set
    request_status = 'invoice_sent', invoice_reference = v_invoice_reference,
    invoice_sent_at = now(), email_dispatch_token = v_email_token
  where id = p_booking_id;

  v_payload := jsonb_build_object(
    'request_reference', v_booking.request_reference,
    'invoice_reference', v_invoice_reference,
    'contact_name', v_booking.contact_name,
    'company_name', v_booking.company_name,
    'branch_name', v_booking.branch_name,
    'space_name', v_booking.space_name,
    'booking_date', (v_booking.starts_at at time zone 'Africa/Johannesburg')::date,
    'starts_at', (v_booking.starts_at at time zone 'Africa/Johannesburg')::time,
    'ends_at', (v_booking.ends_at at time zone 'Africa/Johannesburg')::time,
    'guests', v_booking.guests,
    'amount_zar', v_booking.quote_amount_zar,
    'due_at', v_due_at
  );
  insert into public.booking_email_outbox (booking_id, event, recipient_email, payload)
  values (p_booking_id, 'invoice_sent', lower(btrim(v_booking.contact_email)), v_payload)
  on conflict (booking_id, event, recipient_email) do nothing;

  return jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_reference', v_invoice_reference,
    'due_at', v_due_at,
    'email_token', v_email_token
  );
end;
$$;

revoke all on function public.issue_one_off_booking_invoice(uuid) from public;
grant execute on function public.issue_one_off_booking_invoice(uuid) to authenticated;

create or replace function public.add_cafe_invoice_purchaser_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_email text;
begin
  if coalesce(new.metadata->>'kind', '') <> 'cafe'
    or new.metadata->>'purchaser_id' is null then
    return new;
  end if;
  select profile.full_name, profile.email
    into v_full_name, v_email
  from public.profiles profile
  where profile.id::text = new.metadata->>'purchaser_id';
  if found then
    new.metadata := coalesce(new.metadata, '{}'::jsonb) || jsonb_build_object(
      'purchaser_name', coalesce(nullif(btrim(new.metadata->>'purchaser_name'), ''), nullif(btrim(v_full_name), '')),
      'purchaser_email', nullif(lower(btrim(v_email)), '')
    );
  end if;
  return new;
end;
$$;

revoke all on function public.add_cafe_invoice_purchaser_profile() from public, anon, authenticated;
drop trigger if exists trg_add_cafe_invoice_purchaser_profile on public.invoices;
create trigger trg_add_cafe_invoice_purchaser_profile
before insert on public.invoices
for each row execute function public.add_cafe_invoice_purchaser_profile();

create or replace function public.create_public_facility_request(
  p_space_id uuid,
  p_request_type text,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text,
  p_company_name text,
  p_booking_date date,
  p_starts_at time,
  p_ends_at time,
  p_guests integer,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space record;
  v_request jsonb;
  v_booking_id uuid;
  v_reference text;
  v_request_type_label text;
begin
  if p_request_type is null or p_request_type not in ('tour', 'space') then
    raise exception 'Choose a tour or a space request.';
  end if;

  select
    space.id,
    space.branch_id,
    branch.name as branch_name,
    space.name,
    space.category,
    space.status,
    space.is_bookable,
    space.capacity,
    space.area_sqm
  into v_space
  from public.facility_spaces space
  join public.branches branch on branch.id = space.branch_id
  where space.id = p_space_id
    and branch.status = 'live'
  for update of space;

  if not found then
    raise exception 'Choose an available space from the list.';
  end if;
  if p_request_type = 'tour'
    and not (
      v_space.status = 'shared'
      or (v_space.status = 'vacant' and v_space.category = 'office')
    ) then
    raise exception 'This space is not currently available for tours.';
  end if;
  if p_request_type = 'space'
    and not (
      (v_space.status = 'shared' and (v_space.category = 'meeting_room' or v_space.is_bookable))
      or (v_space.status = 'vacant' and v_space.category = 'office')
    ) then
    raise exception 'This space is not currently available for requests.';
  end if;
  if p_request_type = 'space'
    and v_space.category = 'office'
    and (p_starts_at <> time '00:00' or p_ends_at < time '23:59') then
    raise exception 'Office requests must reserve the full day.';
  end if;
  if p_request_type = 'space'
    and v_space.capacity is not null
    and p_guests > v_space.capacity then
    raise exception 'This space can accommodate up to % people.', v_space.capacity;
  end if;

  v_request_type_label := case
    when p_request_type = 'tour' then 'Tour · ' || v_space.name
    else v_space.name
  end;
  v_request := public.create_public_one_off_booking(
    p_contact_name,
    p_contact_email,
    p_contact_phone,
    p_company_name,
    v_space.branch_name,
    v_request_type_label,
    p_booking_date,
    p_starts_at,
    p_ends_at,
    p_guests,
    p_notes
  );
  v_booking_id := (v_request->>'booking_id')::uuid;
  v_reference := v_request->>'reference';

  update public.bookings
  set facility_space_id = v_space.id
  where id = v_booking_id;

  update public.booking_email_outbox
  set payload = payload || jsonb_build_object(
    'request_type', p_request_type,
    'space_name', v_space.name,
    'capacity', v_space.capacity,
    'area_sqm', v_space.area_sqm
  )
  where booking_id = v_booking_id
    and event = 'request_received';

  update public.notifications
  set body = body || format(
    ' · Capacity: %s · Area: %s',
    coalesce(v_space.capacity::text || ' people', 'not recorded'),
    coalesce(v_space.area_sqm::text || ' m²', 'not recorded')
  )
  where url = '/bookings'
    and body like v_reference || ' · %';

  return v_request || jsonb_build_object(
    'facility_space_id', v_space.id,
    'space_name', v_space.name,
    'capacity', v_space.capacity,
    'area_sqm', v_space.area_sqm
  );
end;
$$;

revoke all on function public.create_public_facility_request(
  uuid, text, text, text, text, text, date, time, time, integer, text
) from public;
grant execute on function public.create_public_facility_request(
  uuid, text, text, text, text, text, date, time, time, integer, text
) to anon, authenticated;

notify pgrst, 'reload schema';
