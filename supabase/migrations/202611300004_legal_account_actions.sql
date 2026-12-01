alter table public.union_station_requests
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users(id) on delete set null;

create or replace function public.cancel_own_union_station_request(p_request_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.union_station_requests%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to cancel a venue request.';
  end if;

  select *
  into v_request
  from public.union_station_requests
  where id = p_request_id
    and submitted_by = auth.uid()
  for update;

  if not found then
    raise exception 'Venue request not found or you do not have permission to cancel it.';
  end if;

  if (v_request.event_date + v_request.starts_time) at time zone 'Africa/Johannesburg' <= now() then
    raise exception 'This venue request is no longer in the future.';
  end if;

  if v_request.status not in ('submitted', 'in_review', 'quoted') then
    raise exception 'Invoiced or confirmed venue arrangements must be cancelled through the venue team.';
  end if;

  if v_request.booking_id is not null then
    update public.bookings
    set status = 'cancelled'::public.booking_status,
        request_status = 'declined'
    where id = v_request.booking_id
      and booked_by = auth.uid();

    if not found then
      raise exception 'The linked booking could not be cancelled. Please contact the venue team.';
    end if;
  end if;

  update public.union_station_requests
  set status = 'declined'::public.us_status,
      cancelled_at = now(),
      cancelled_by = auth.uid()
  where id = v_request.id;

  insert into public.union_station_approvals (
    request_id,
    actor_id,
    from_status,
    to_status,
    comment
  ) values (
    v_request.id,
    auth.uid(),
    v_request.status,
    'declined'::public.us_status,
    'Cancelled by the account holder from the Account page.'
  );

  insert into public.notifications (profile_id, title, body, url)
  select distinct assigned.user_id,
         'Union Station request cancelled',
         v_request.reference || ' · ' || v_request.client_company || ' cancelled their future venue request.',
         '/union-station-admin'
  from public.user_roles assigned
  where assigned.user_id is distinct from auth.uid()
    and (
      assigned.role::text in ('group_admin', 'group_ceo', 'superadmin', 'crm_manager', 'sales_manager')
      or (
        assigned.role::text in ('branch_manager', 'community_manager')
        and assigned.branch_id = v_request.branch_id
      )
    );

  return v_request.reference;
end;
$$;

revoke all on function public.cancel_own_union_station_request(uuid) from public, anon;
grant execute on function public.cancel_own_union_station_request(uuid) to authenticated;

create or replace function public.request_account_deletion()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_ticket uuid;
  v_branch_id uuid;
  v_ticket_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sign in to request account deletion.';
  end if;

  select id
  into v_existing_ticket
  from public.support_tickets
  where raised_by = v_user_id
    and subject = 'Account deletion request'
    and status in ('open', 'in_progress')
  order by created_at desc
  limit 1;

  if v_existing_ticket is not null then
    return v_existing_ticket;
  end if;

  select branch_id
  into v_branch_id
  from public.organization_members
  where user_id = v_user_id
    and status = 'active'
  limit 1;

  if v_branch_id is null then
    select work_branch_id
    into v_branch_id
    from public.profiles
    where id = v_user_id;
  end if;

  insert into public.support_tickets (
    branch_id,
    raised_by,
    subject,
    body,
    priority,
    status
  ) values (
    v_branch_id,
    v_user_id,
    'Account deletion request',
    'The account holder requests deletion of their account. Please verify their identity and review outstanding bookings, invoices, legal retention requirements, and shared organization records before processing. Remove or de-identify personal information that is no longer required, and retain only records that must be kept or are needed to protect other users and organizations.',
    'medium',
    'open'
  )
  returning id into v_ticket_id;

  return v_ticket_id;
end;
$$;

revoke all on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

notify pgrst, 'reload schema';
