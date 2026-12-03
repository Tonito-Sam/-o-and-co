create table if not exists public.invoice_email_outbox (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  recipient_email text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (invoice_id, recipient_email)
);

alter table public.invoice_email_outbox enable row level security;
revoke all on public.invoice_email_outbox from anon, authenticated;
grant all on public.invoice_email_outbox to service_role;

alter table public.booking_email_outbox
  drop constraint if exists booking_email_outbox_event_check;
alter table public.booking_email_outbox
  add constraint booking_email_outbox_event_check
  check (event in (
    'request_received',
    'finance_quote_ready',
    'customer_quote_ready',
    'union_station_quote_ready',
    'invoice_sent',
    'booking_confirmed',
    'booking_declined'
  ));

create or replace function public.queue_one_off_booking_quote_email()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_contact_name text;
  v_contact_email text;
  v_company_name text;
  v_branch_name text;
begin
  if new.request_status is distinct from 'quoted' or old.request_status is not distinct from 'quoted' then
    return new;
  end if;

  select lead.contact_name, lead.contact_email, lead.company_name, branch.name
  into v_contact_name, v_contact_email, v_company_name, v_branch_name
  from public.leads lead
  join public.branches branch on branch.id = new.branch_id
  where lead.id = new.lead_id;

  if nullif(btrim(v_contact_email), '') is null then return new; end if;

  insert into public.booking_email_outbox (booking_id, event, recipient_email, payload)
  values (
    new.id,
    'customer_quote_ready',
    lower(btrim(v_contact_email)),
    jsonb_build_object(
      'request_reference', new.request_reference,
      'contact_name', v_contact_name,
      'company_name', v_company_name,
      'branch_name', v_branch_name,
      'space_name', new.space_name,
      'booking_date', (new.starts_at at time zone 'Africa/Johannesburg')::date,
      'starts_at', (new.starts_at at time zone 'Africa/Johannesburg')::time,
      'ends_at', (new.ends_at at time zone 'Africa/Johannesburg')::time,
      'guests', new.guests,
      'amount_zar', new.quote_amount_zar,
      'quote_notes', new.quote_notes
    )
  )
  on conflict (booking_id, event, recipient_email) do nothing;

  return new;
end;
$$;

revoke all on function public.queue_one_off_booking_quote_email() from public, anon, authenticated;

drop trigger if exists trg_queue_one_off_booking_quote_email on public.bookings;
create trigger trg_queue_one_off_booking_quote_email
after update of request_status on public.bookings
for each row execute function public.queue_one_off_booking_quote_email();

drop function if exists public.submit_union_station_quote(uuid, integer, text);
create function public.submit_union_station_quote(
  p_request_id uuid,
  p_quote_amount_zar integer,
  p_quote_notes text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_request public.union_station_requests%rowtype;
  v_branch_name text;
  v_email_token text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  if auth.uid() is null then raise exception 'Sign in to prepare a Union Station quote.'; end if;
  if p_quote_amount_zar is null or p_quote_amount_zar < 1 or p_quote_amount_zar > 10000000 then
    raise exception 'Enter a valid quote amount.';
  end if;
  if length(coalesce(p_quote_notes, '')) > 2000 then raise exception 'Quote notes are too long.'; end if;

  select * into v_request
  from public.union_station_requests
  where id = p_request_id
  for update;
  if not found then raise exception 'Union Station request not found.'; end if;
  if v_request.status not in ('submitted', 'in_review') then
    raise exception 'Only submitted or in-review requests can be quoted.';
  end if;
  if not (
    public.is_global_crm_staff(auth.uid())
    or public.has_role(auth.uid(), 'group_ceo')
    or public.is_platform_admin(auth.uid())
    or public.is_branch_manager(auth.uid(), v_request.branch_id)
  ) then raise exception 'You cannot prepare quotes for this branch.'; end if;

  update public.union_station_requests set
    estimate_zar = p_quote_amount_zar,
    status = 'quoted'::public.us_status,
    approver_id = auth.uid(),
    approved_at = now()
  where id = p_request_id;

  insert into public.union_station_approvals(request_id, actor_id, from_status, to_status, comment)
  values (p_request_id, auth.uid(), v_request.status, 'quoted'::public.us_status, nullif(btrim(p_quote_notes), ''));

  if v_request.lead_id is not null then
    update public.leads set stage = 'proposal_sent', sales_stage = 'Proposal Sent'
    where id = v_request.lead_id;
  end if;

  if v_request.booking_id is not null and nullif(btrim(v_request.contact_email), '') is not null then
    select name into v_branch_name from public.branches where id = v_request.branch_id;
    update public.bookings set email_dispatch_token = v_email_token
    where id = v_request.booking_id;
    insert into public.booking_email_outbox (booking_id, event, recipient_email, payload)
    values (
      v_request.booking_id,
      'union_station_quote_ready',
      lower(btrim(v_request.contact_email)),
      jsonb_build_object(
        'request_reference', v_request.reference,
        'contact_name', v_request.contact_name,
        'company_name', v_request.client_company,
        'contact_email', v_request.contact_email,
        'branch_name', v_branch_name,
        'space_name', 'Union Station - ' || v_request.event_type,
        'booking_date', v_request.event_date,
        'starts_at', v_request.starts_time,
        'ends_at', v_request.ends_time,
        'guests', v_request.attendees,
        'amount_zar', p_quote_amount_zar,
        'quote_notes', p_quote_notes,
        'event_type', v_request.event_type,
        'layout', v_request.layout,
        'catering', v_request.catering,
        'menu_requirements', v_request.menu_requirements,
        'equipment_requirements', v_request.equipment_requirements,
        'av_addons', v_request.av_addons,
        'notes', v_request.notes
      )
    )
    on conflict (booking_id, event, recipient_email) do nothing;
  end if;

  return jsonb_build_object(
    'reference', v_request.reference,
    'booking_id', v_request.booking_id,
    'email_token', case when v_request.booking_id is not null then v_email_token end
  );
end;
$$;

revoke all on function public.submit_union_station_quote(uuid, integer, text) from public;
grant execute on function public.submit_union_station_quote(uuid, integer, text) to authenticated;

create or replace function public.notify_invoice_delivery()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_recipient_email text;
  v_customer_name text;
  v_organization_id uuid;
  v_booking_request_status text;
  v_booking_contact_email text;
  v_booking_profile_id uuid;
  v_union_submitted_by uuid;
  v_payload jsonb;
begin
  if new.status::text <> 'sent' then return new; end if;
  if tg_op = 'UPDATE' and old.status::text = 'sent' then return new; end if;

  select
    coalesce(
      nullif(lower(btrim(tenant.primary_contact_email)), ''),
      nullif(lower(btrim(union_request.contact_email)), ''),
      nullif(lower(btrim(lead.contact_email)), ''),
      (
        select lower(btrim(profile.email))
        from public.organization_members member
        join public.profiles profile on profile.id = member.user_id
        where member.organization_id = coalesce(
          invoice.organization_id,
          tenant.organization_id,
          union_request.organization_id,
          lead.organization_id
        )
          and member.status = 'active'
          and nullif(btrim(profile.email), '') is not null
        order by case when member.role = 'admin' then 0 else 1 end, member.joined_at
        limit 1
      )
    ),
    coalesce(
      organization.name,
      company.name,
      union_request.client_company,
      lead.company_name,
      'Office & Co customer'
    ),
    coalesce(
      invoice.organization_id,
      tenant.organization_id,
      union_request.organization_id,
      lead.organization_id
    ),
    booking.request_status,
    lead.contact_email,
    booking.booked_by,
    union_request.submitted_by
  into
    v_recipient_email,
    v_customer_name,
    v_organization_id,
    v_booking_request_status,
    v_booking_contact_email,
    v_booking_profile_id,
    v_union_submitted_by
  from public.invoices invoice
  left join public.tenants tenant on tenant.id = invoice.tenant_id
  left join public.companies company on company.id = tenant.company_id
  left join public.union_station_requests union_request on union_request.id = invoice.union_request_id
  left join public.bookings booking on booking.id = invoice.booking_id
  left join public.leads lead on lead.id = booking.lead_id
  left join public.organizations organization on organization.id = coalesce(
    invoice.organization_id,
    tenant.organization_id,
    union_request.organization_id,
    lead.organization_id
  )
  where invoice.id = new.id;

  v_payload := jsonb_build_object(
    'reference', new.reference,
    'amount_zar', new.amount_zar,
    'issued_at', new.issued_at,
    'due_at', new.due_at,
    'customer_name', v_customer_name,
    'metadata', coalesce(new.metadata, '{}'::jsonb)
  );

  if not (new.booking_id is not null and v_booking_request_status is not null)
    and v_recipient_email is not null then
    insert into public.invoice_email_outbox (invoice_id, recipient_email, payload)
    values (new.id, v_recipient_email, v_payload)
    on conflict (invoice_id, recipient_email) do nothing;
  end if;

  if new.booking_id is not null and v_booking_request_status is not null then
    return new;
  end if;

  insert into public.notifications (profile_id, title, body, url)
  select distinct recipient.profile_id,
    'Invoice issued · ' || new.reference,
    v_customer_name || ' · R' || to_char(new.amount_zar, 'FM999G999G990')
      || ' · Due ' || to_char(new.due_at, 'DD Mon YYYY'),
    '/billing'
  from (
    select member.user_id as profile_id
    from public.organization_members member
    where member.organization_id = v_organization_id
      and member.status = 'active'
      and member.user_id is distinct from v_union_submitted_by
    union
    select profile.id
    from public.profiles profile
    where lower(profile.email) = v_recipient_email
      and profile.id is distinct from v_union_submitted_by
    union
    select v_booking_profile_id
    where v_booking_profile_id is not null
      and v_booking_profile_id is distinct from v_union_submitted_by
  ) recipient
  where recipient.profile_id is not null;

  return new;
end;
$$;

revoke all on function public.notify_invoice_delivery() from public, anon, authenticated;

create or replace function public.can_deliver_invoice_email(_invoice_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1
    from public.invoices invoice
    left join public.tenants tenant on tenant.id = invoice.tenant_id
    left join public.union_station_requests union_request on union_request.id = invoice.union_request_id
    left join public.bookings booking on booking.id = invoice.booking_id
    left join public.branch_resource_bookings resource_booking
      on resource_booking.id = invoice.resource_booking_id
    left join public.branches branch on branch.id = coalesce(
      tenant.branch_id,
      union_request.branch_id,
      booking.branch_id,
      resource_booking.branch_id
    )
    where invoice.id = _invoice_id
      and (
        public.has_role(auth.uid(), 'finance')
        or public.has_role(auth.uid(), 'group_ceo')
        or public.is_platform_admin(auth.uid())
        or public.is_global_crm_staff(auth.uid())
        or public.has_organization_role(
          auth.uid(),
          coalesce(invoice.organization_id, tenant.organization_id, union_request.organization_id)
        )
        or (branch.id is not null and public.can_manage_branch(auth.uid(), branch.id))
      )
  );
$$;

revoke all on function public.can_deliver_invoice_email(uuid) from public, anon;
grant execute on function public.can_deliver_invoice_email(uuid) to authenticated;

drop trigger if exists trg_notify_invoice_delivery on public.invoices;
create trigger trg_notify_invoice_delivery
after insert or update of status on public.invoices
for each row execute function public.notify_invoice_delivery();

create or replace function public.notify_one_off_booking_contact()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_contact_email text;
  v_organization_id uuid;
  v_title text;
  v_body text;
  v_url text;
begin
  if new.request_status is null or new.request_status is not distinct from old.request_status then
    return new;
  end if;

  if new.request_status not in ('quoted', 'invoice_sent', 'confirmed', 'declined') then
    return new;
  end if;

  select lead.contact_email, lead.organization_id
  into v_contact_email, v_organization_id
  from public.leads lead
  where lead.id = new.lead_id;

  v_title := case new.request_status
    when 'quoted' then 'Booking quote ready'
    when 'invoice_sent' then 'Booking invoice issued'
    when 'confirmed' then 'Booking confirmed'
    else 'Booking request declined'
  end;
  v_body := coalesce(new.request_reference, 'Booking request')
    || case
      when new.request_status = 'invoice_sent' then ' · ' || coalesce(new.invoice_reference, 'Invoice issued')
      when new.request_status = 'quoted' and new.quote_amount_zar is not null
        then ' · R' || to_char(new.quote_amount_zar, 'FM999G999G990')
      else ''
    end;
  v_url := case when new.request_status = 'invoice_sent' then '/billing' else '/bookings' end;

  insert into public.notifications (profile_id, title, body, url)
  select distinct recipient.profile_id, v_title, v_body, v_url
  from (
    select member.user_id as profile_id
    from public.organization_members member
    where member.organization_id = v_organization_id and member.status = 'active'
    union
    select profile.id
    from public.profiles profile
    where lower(profile.email) = lower(v_contact_email)
    union
    select new.booked_by
    where new.booked_by is not null
  ) recipient
  where recipient.profile_id is not null;

  return new;
end;
$$;

revoke all on function public.notify_one_off_booking_contact() from public, anon, authenticated;

drop trigger if exists trg_notify_one_off_booking_contact on public.bookings;
create trigger trg_notify_one_off_booking_contact
after update of request_status on public.bookings
for each row execute function public.notify_one_off_booking_contact();
