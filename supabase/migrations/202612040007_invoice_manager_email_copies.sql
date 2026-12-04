create or replace function public.queue_invoice_manager_email_copies()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_branch_id uuid;
  v_booking_request_status text;
  v_customer_name text;
  v_payload jsonb;
begin
  if new.status::text <> 'sent' then return new; end if;
  if tg_op = 'UPDATE' and old.status::text = 'sent' then return new; end if;

  select
    coalesce(
      tenant.branch_id,
      union_request.branch_id,
      booking.branch_id,
      resource_booking.branch_id,
      metadata_branch.id
    ),
    booking.request_status,
    coalesce(
      organization.name,
      company.name,
      union_request.client_company,
      lead.company_name,
      'Office & Co customer'
    )
  into v_branch_id, v_booking_request_status, v_customer_name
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
  left join public.branch_resource_bookings resource_booking
    on resource_booking.id = invoice.resource_booking_id
  left join public.branches metadata_branch
    on metadata_branch.id::text = invoice.metadata->>'branch_id'
  where invoice.id = new.id;

  if v_branch_id is null
    or (new.booking_id is not null and v_booking_request_status is not null) then
    return new;
  end if;

  v_payload := jsonb_build_object(
    'reference', new.reference,
    'amount_zar', new.amount_zar,
    'issued_at', new.issued_at,
    'due_at', new.due_at,
    'customer_name', v_customer_name,
    'metadata', coalesce(new.metadata, '{}'::jsonb)
  );

  insert into public.invoice_email_outbox (invoice_id, recipient_email, payload)
  select distinct new.id, lower(btrim(profile.email)), v_payload
  from public.user_roles assigned
  join public.profiles profile on profile.id = assigned.user_id
  where assigned.role::text in ('branch_manager', 'community_manager')
    and assigned.branch_id in (v_branch_id, public.parent_branch_id(v_branch_id))
    and nullif(btrim(profile.email), '') is not null
  on conflict (invoice_id, recipient_email) do nothing;

  return new;
end;
$$;

revoke all on function public.queue_invoice_manager_email_copies() from public, anon, authenticated;

drop trigger if exists trg_queue_invoice_manager_email_copies on public.invoices;
create trigger trg_queue_invoice_manager_email_copies
after insert or update on public.invoices
for each row execute function public.queue_invoice_manager_email_copies();

create or replace function public.queue_booking_invoice_manager_email_copies()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_branch_id uuid;
begin
  select branch_id into v_branch_id
  from public.bookings
  where id = new.booking_id;

  if v_branch_id is null then return new; end if;

  insert into public.booking_email_outbox (booking_id, event, recipient_email, payload)
  select distinct new.booking_id, new.event, lower(btrim(profile.email)),
    new.payload || jsonb_build_object('internal', true)
  from public.user_roles assigned
  join public.profiles profile on profile.id = assigned.user_id
  where assigned.role::text in ('branch_manager', 'community_manager')
    and assigned.branch_id in (v_branch_id, public.parent_branch_id(v_branch_id))
    and nullif(btrim(profile.email), '') is not null
  on conflict (booking_id, event, recipient_email) do nothing;

  return new;
end;
$$;

revoke all on function public.queue_booking_invoice_manager_email_copies() from public, anon, authenticated;

drop trigger if exists trg_queue_booking_invoice_manager_email_copies on public.booking_email_outbox;
create trigger trg_queue_booking_invoice_manager_email_copies
after insert on public.booking_email_outbox
for each row
when (new.event = 'invoice_sent' and new.payload->>'internal' is distinct from 'true')
execute function public.queue_booking_invoice_manager_email_copies();
