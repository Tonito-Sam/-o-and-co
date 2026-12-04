create or replace function public.is_branch_manager(_user_id uuid, _branch_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _branch_id is not null and exists (
    select 1
    from public.user_roles assignment
    where assignment.user_id = _user_id
      and assignment.role::text in ('branch_manager', 'community_manager')
      and assignment.branch_id in (_branch_id, public.parent_branch_id(_branch_id))
  );
$$;

create or replace function public.can_manage_cafe_branch(_user_id uuid, _branch_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(_user_id, 'group_ceo') or exists (
    select 1
    from public.user_roles ur
    where ur.user_id = _user_id
      and ur.branch_id = _branch_id
      and ur.role::text in ('cafe_manager', 'branch_manager', 'community_manager')
  );
$$;

drop policy if exists branch_shop_orders_read on public.branch_shop_orders;
create policy branch_shop_orders_read on public.branch_shop_orders for select to authenticated
  using (
    ordered_by = auth.uid()
    or public.is_branch_manager(auth.uid(), branch_id)
    or public.has_role(auth.uid(), 'group_ceo')
  );

drop policy if exists branch_shop_orders_manage on public.branch_shop_orders;
create policy branch_shop_orders_manage on public.branch_shop_orders for update to authenticated
  using (public.is_branch_manager(auth.uid(), branch_id) or public.has_role(auth.uid(), 'group_ceo'))
  with check (public.is_branch_manager(auth.uid(), branch_id) or public.has_role(auth.uid(), 'group_ceo'));

drop policy if exists branch_shop_order_items_read on public.branch_shop_order_items;
create policy branch_shop_order_items_read on public.branch_shop_order_items for select to authenticated
  using (
    exists (
      select 1
      from public.branch_shop_orders orders
      where orders.id = order_id
        and (
          orders.ordered_by = auth.uid()
          or public.is_branch_manager(auth.uid(), orders.branch_id)
          or public.has_role(auth.uid(), 'group_ceo')
        )
    )
  );

drop policy if exists rsvps_self on public.event_rsvps;
create policy rsvps_self on public.event_rsvps for all to authenticated
  using (
    profile_id = auth.uid()
    or exists (
      select 1 from public.events event_row
      where event_row.id = event_rsvps.event_id
        and public.is_branch_manager(auth.uid(), event_row.branch_id)
    )
  )
  with check (profile_id = auth.uid());

drop policy if exists events_staff_write on public.events;
create policy events_staff_write on public.events for all to authenticated
  using (
    public.is_branch_manager(auth.uid(), branch_id)
    or public.has_role(auth.uid(), 'group_ceo')
    or public.is_platform_admin(auth.uid())
  )
  with check (
    public.is_branch_manager(auth.uid(), branch_id)
    or public.has_role(auth.uid(), 'group_ceo')
    or public.is_platform_admin(auth.uid())
  );

drop policy if exists union_station_requests_checkin_manager_read on public.union_station_requests;
create policy union_station_requests_checkin_manager_read
  on public.union_station_requests for select to authenticated
  using (
    exists (
      select 1
      from public.user_roles role_assignment
      where role_assignment.user_id = auth.uid()
        and role_assignment.role in ('group_admin', 'group_ceo', 'superadmin')
    )
    or public.is_branch_manager(auth.uid(), branch_id)
  );

drop policy if exists tickets_select_scope on public.support_tickets;
create policy tickets_select_scope on public.support_tickets for select to authenticated
  using (
    raised_by = auth.uid()
    or assignee_id = auth.uid()
    or public.is_branch_manager(auth.uid(), branch_id)
    or public.has_role(auth.uid(), 'superadmin')
    or public.has_role(auth.uid(), 'group_ceo')
    or public.has_role(auth.uid(), 'sales_manager')
  );

drop policy if exists tickets_staff_update on public.support_tickets;
create policy tickets_staff_update on public.support_tickets for update to authenticated
  using (
    assignee_id = auth.uid()
    or public.is_branch_manager(auth.uid(), branch_id)
    or public.has_role(auth.uid(), 'superadmin')
    or public.has_role(auth.uid(), 'group_ceo')
    or public.has_role(auth.uid(), 'sales_manager')
  )
  with check (
    assignee_id = auth.uid()
    or public.is_branch_manager(auth.uid(), branch_id)
    or public.has_role(auth.uid(), 'superadmin')
    or public.has_role(auth.uid(), 'group_ceo')
    or public.has_role(auth.uid(), 'sales_manager')
  );

drop policy if exists support_ticket_messages_select_scope on public.support_ticket_messages;
create policy support_ticket_messages_select_scope
  on public.support_ticket_messages for select to authenticated
  using (
    exists (
      select 1 from public.support_tickets ticket
      where ticket.id = ticket_id
        and (
          ticket.raised_by = auth.uid()
          or ticket.assignee_id = auth.uid()
          or public.is_branch_manager(auth.uid(), ticket.branch_id)
          or public.has_role(auth.uid(), 'superadmin')
          or public.has_role(auth.uid(), 'group_ceo')
          or public.has_role(auth.uid(), 'sales_manager')
        )
    )
  );

drop policy if exists support_ticket_messages_insert_scope on public.support_ticket_messages;
create policy support_ticket_messages_insert_scope
  on public.support_ticket_messages for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.support_tickets ticket
      where ticket.id = ticket_id
        and (
          ticket.raised_by = auth.uid()
          or ticket.assignee_id = auth.uid()
          or public.is_branch_manager(auth.uid(), ticket.branch_id)
          or public.has_role(auth.uid(), 'superadmin')
          or public.has_role(auth.uid(), 'group_ceo')
          or public.has_role(auth.uid(), 'sales_manager')
        )
    )
  );

drop policy if exists invoices_branch_manager_read on public.invoices;
create policy invoices_branch_manager_read on public.invoices for select to authenticated using (
  exists (
    select 1 from public.user_roles assigned
    where assigned.user_id = auth.uid()
      and assigned.role::text in ('branch_manager', 'community_manager')
      and invoices.metadata->>'branch_id' = assigned.branch_id::text
  )
);

drop policy if exists profiles_self_select on public.profiles;
create policy profiles_self_select on public.profiles for select to authenticated using (
  auth.uid() = id
  or public.is_platform_admin(auth.uid())
  or public.has_role(auth.uid(), 'group_ceo')
  or (
    profiles.work_branch_id is not null
    and public.is_branch_manager(auth.uid(), profiles.work_branch_id)
  )
  or exists (
    select 1 from public.user_roles assigned
    where assigned.user_id = profiles.id
      and assigned.branch_id is not null
      and public.is_branch_manager(auth.uid(), assigned.branch_id)
  )
);

create or replace function public.enforce_branch_manager_tenant_scope()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (
    public.has_role(auth.uid(), 'branch_manager')
    or public.has_role(auth.uid(), 'community_manager')
  )
    and not (
      public.has_role(auth.uid(), 'superadmin')
      or public.has_role(auth.uid(), 'group_admin')
      or public.has_role(auth.uid(), 'group_ceo')
      or public.has_role(auth.uid(), 'crm_manager')
      or public.has_role(auth.uid(), 'sales_manager')
      or public.has_role(auth.uid(), 'finance')
    )
    and not exists (
      select 1 from public.user_roles assigned
      where assigned.user_id = auth.uid()
        and assigned.role::text in ('branch_manager', 'community_manager')
        and assigned.branch_id = new.branch_id
    ) then
    raise exception 'Branch managers can only manage tenant records for their assigned branches.';
  end if;
  return new;
end;
$$;

create or replace function public.get_financial_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_user_id uuid := auth.uid();
  v_branch_ids uuid[];
  v_is_global boolean;
  v_result jsonb;
begin
  if v_user_id is null then raise exception 'Sign in to view financial performance.'; end if;

  v_is_global := public.is_global_tenant_staff(v_user_id) or public.is_platform_admin(v_user_id);
  if v_is_global then
    select coalesce(array_agg(id), '{}'::uuid[]) into v_branch_ids
    from public.branches where status = 'live';
  else
    select coalesce(array_agg(distinct branch_id), '{}'::uuid[]) into v_branch_ids
    from public.user_roles
    where user_id = v_user_id
      and role::text in ('branch_manager', 'community_manager')
      and branch_id is not null;
    if cardinality(v_branch_ids) = 0 then
      raise exception 'You do not have access to a branch financial overview.';
    end if;
  end if;

  with scoped_branches as (
    select b.id, b.name, b.capacity
    from public.branches b
    where b.status = 'live' and b.id = any(v_branch_ids)
  ), invoice_branch as (
    select i.id, i.amount_zar, i.status, i.issued_at, i.paid_at,
      coalesce(t.branch_id, booking.branch_id, resource_booking.branch_id, metadata_branch.id) as branch_id
    from public.invoices i
    left join public.tenants t on t.id = i.tenant_id
    left join public.bookings booking on booking.id = i.booking_id
    left join public.branch_resource_bookings resource_booking on resource_booking.id = i.resource_booking_id
    left join public.branches metadata_branch
      on metadata_branch.id::text = i.metadata->>'branch_id'
      or metadata_branch.slug = i.metadata->>'branch_id'
  ), branch_rows as (
    select b.id, b.name, coalesce(b.capacity, 0) as capacity,
      coalesce((select count(*) from public.tenants t where t.branch_id = b.id and t.status = 'active'), 0) as active_tenants,
      coalesce((select sum(t.desks) from public.tenants t where t.branch_id = b.id and t.status = 'active'), 0) as occupied_desks,
      coalesce((select sum(t.mrr_zar) from public.tenants t where t.branch_id = b.id and t.status = 'active'), 0) as monthly_recurring,
      coalesce((select sum(i.amount_zar) from invoice_branch i
        where i.branch_id = b.id and i.status = 'paid'
          and i.paid_at >= date_trunc('month', current_date)::date), 0) as collected_this_month,
      coalesce((select sum(i.amount_zar) from invoice_branch i
        where i.branch_id = b.id and i.status not in ('paid', 'void')), 0) as open_receivables,
      coalesce((select sum(i.amount_zar) from invoice_branch i
        where i.branch_id = b.id and i.status = 'overdue'), 0) as overdue_receivables,
      coalesce((select count(*) from public.leads l
        where l.branch_id = b.id and l.sales_stage not in ('Active Tenant', 'Lost')), 0) as open_leads,
      coalesce((select sum(l.value_zar) from public.leads l
        where l.branch_id = b.id and l.sales_stage not in ('Active Tenant', 'Lost')), 0) as pipeline_value,
      coalesce((select count(*) from public.bookings bk
        where bk.branch_id = b.id and bk.status = 'held'), 0)
      + coalesce((select count(*) from public.branch_resource_bookings rb
        where rb.branch_id = b.id and rb.status = 'requested'), 0) as pending_bookings
    from scoped_branches b
  ), monthly_rows as (
    select month_start,
      coalesce(sum(i.amount_zar) filter (where i.status = 'paid'), 0) as collected,
      coalesce(sum(i.amount_zar) filter (where i.status not in ('paid', 'void')), 0) as outstanding
    from generate_series(
      date_trunc('month', current_date)::date - interval '11 months',
      date_trunc('month', current_date)::date,
      interval '1 month'
    ) as months(month_start)
    left join invoice_branch i on i.branch_id = any(v_branch_ids)
      and date_trunc('month', coalesce(i.paid_at, i.issued_at)) = month_start
    group by month_start
  )
  select jsonb_build_object(
    'scope', case when v_is_global then 'group' else 'branch' end,
    'totals', jsonb_build_object(
      'monthly_recurring', coalesce((select sum(monthly_recurring) from branch_rows), 0),
      'collected_this_month', coalesce((select sum(collected_this_month) from branch_rows), 0),
      'open_receivables', coalesce((select sum(open_receivables) from branch_rows), 0),
      'overdue_receivables', coalesce((select sum(overdue_receivables) from branch_rows), 0),
      'active_tenants', coalesce((select sum(active_tenants) from branch_rows), 0),
      'open_leads', coalesce((select sum(open_leads) from branch_rows), 0),
      'pipeline_value', coalesce((select sum(pipeline_value) from branch_rows), 0),
      'pending_bookings', coalesce((select sum(pending_bookings) from branch_rows), 0)
    ),
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'capacity', capacity,
        'active_tenants', active_tenants, 'monthly_recurring', monthly_recurring,
        'occupied_desks', occupied_desks,
        'desk_occupancy_percent', case when capacity > 0 then least(100, round(occupied_desks::numeric / capacity * 100)::integer) else 0 end,
        'collected_this_month', collected_this_month, 'open_receivables', open_receivables,
        'overdue_receivables', overdue_receivables, 'open_leads', open_leads,
        'pipeline_value', pipeline_value, 'pending_bookings', pending_bookings,
        'risk_score', least(100, round(overdue_receivables::numeric / greatest(monthly_recurring, 1) * 100)::integer)
      ) order by overdue_receivables desc, name)
      from branch_rows
    ), '[]'::jsonb),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object(
        'month', to_char(month_start, 'Mon YY'),
        'collected', collected,
        'outstanding', outstanding
      ) order by month_start)
      from monthly_rows
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.notify_branch_booking_managers()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_branch_id uuid;
  v_space text := coalesce(new.space_name, 'Space booking');
  v_reference text := coalesce(new.request_reference, new.invoice_reference, 'Booking request');
begin
  v_branch_id := coalesce(new.branch_id, (select branch_id from public.rooms where id = new.room_id));
  if v_branch_id is null then return new; end if;
  insert into public.notifications(profile_id, title, body, url)
  select distinct assigned.user_id, 'New booking request · ' || branch.name,
    v_reference || ' · ' || v_space || ' · ' || to_char(new.starts_at at time zone 'Africa/Johannesburg', 'DD Mon YYYY HH24:MI'), '/bookings'
  from public.user_roles assigned
  join public.branches branch on branch.id = v_branch_id
  where assigned.role::text in ('group_admin', 'group_ceo', 'superadmin', 'crm_manager')
     or (assigned.role::text in ('branch_manager', 'community_manager') and assigned.branch_id = v_branch_id)
     or (assigned.role::text = 'rosebank_sales' and assigned.branch_id = v_branch_id)
     or (assigned.role::text = 'sales_manager' and (assigned.branch_id = v_branch_id or assigned.branch_id is null));
  return new;
end;
$$;

create or replace function public.notify_branch_resource_managers()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_resource_name text;
begin
  select coalesce(o.name, d.name, p.name, e.name, 'Resource booking') into v_resource_name
  from public.branch_resource_bookings booking
  left join public.branch_offices o on o.id = booking.office_id
  left join public.branch_desks d on d.id = booking.desk_id
  left join public.branch_parking_spaces p on p.id = booking.parking_space_id
  left join public.branch_equipment e on e.id = booking.equipment_id
  where booking.id = new.id;
  insert into public.notifications(profile_id, title, body, url)
  select distinct assigned.user_id, 'New resource request · ' || branch.name,
    coalesce(v_resource_name, 'Resource booking') || ' · ' || to_char(new.starts_at at time zone 'Africa/Johannesburg', 'DD Mon YYYY HH24:MI'), '/bookings'
  from public.user_roles assigned
  join public.branches branch on branch.id = new.branch_id
  where (assigned.role::text in ('branch_manager', 'community_manager') and assigned.branch_id = new.branch_id)
     or assigned.role::text in ('group_admin', 'group_ceo', 'crm_manager');
  return new;
end;
$$;

create or replace function public.notify_support_ticket_branch_managers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.branch_id is null then return new; end if;

  insert into public.notifications(profile_id, title, body, url)
  select distinct assigned.user_id,
    'New support request · ' || branch.name,
    coalesce(new.reference, 'Support request') || ' · ' || new.subject,
    '/support'
  from public.user_roles assigned
  join public.branches branch on branch.id = new.branch_id
  where assigned.role::text in ('branch_manager', 'community_manager')
    and assigned.branch_id = new.branch_id
    and assigned.user_id is distinct from new.raised_by;

  return new;
end;
$$;

create or replace function public.notify_cafe_restock_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_item public.cafe_pantry_items%rowtype;
  v_branch_name text;
begin
  select * into v_item from public.cafe_pantry_items where id = new.item_id;
  select name into v_branch_name from public.branches where id = new.branch_id;

  insert into public.notifications(profile_id, title, body, url)
  select distinct assigned.user_id,
    'Pantry restock requested · ' || coalesce(v_branch_name, 'Branch'),
    v_item.name || ' · ' || trim(trailing '.' from to_char(new.quantity, 'FM999999999990.99')) || ' ' || v_item.unit,
    '/cafe'
  from public.user_roles assigned
  where assigned.role::text in ('branch_manager', 'community_manager')
    and assigned.branch_id = new.branch_id
    and assigned.user_id is distinct from new.requested_by;

  return new;
end;
$$;

create or replace function public.notify_union_station_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.submitted_by is not null then
    insert into public.notifications(profile_id, title, body, url)
    values (
      new.submitted_by,
      'Union Station enquiry received',
      new.reference || ' · Your event enquiry is with the venue team.',
      '/billing'
    );
  end if;

  insert into public.notifications(profile_id, title, body, url)
  select distinct assigned.user_id, 'New Union Station enquiry',
    new.reference || ' · ' || new.client_company || ' · ' || new.event_type,
    '/union-station-admin'
  from public.user_roles assigned
  where assigned.user_id is distinct from new.submitted_by
    and (
      assigned.role::text in ('group_admin', 'group_ceo', 'superadmin', 'crm_manager', 'sales_manager')
      or (assigned.role::text in ('branch_manager', 'community_manager') and assigned.branch_id = new.branch_id)
    );
  return new;
end;
$$;

create or replace function public.notify_community_manager_booking_email()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_branch_id uuid;
begin
  select branch_id into v_branch_id
  from public.bookings
  where id = new.booking_id;

  if v_branch_id is null then return new; end if;

  insert into public.booking_email_outbox(booking_id, event, recipient_email, payload)
  select new.booking_id, new.event, lower(btrim(profile.email)),
    new.payload || jsonb_build_object('internal', true)
  from public.user_roles assigned
  join public.profiles profile on profile.id = assigned.user_id
  where assigned.role::text = 'community_manager'
    and assigned.branch_id = v_branch_id
    and nullif(btrim(profile.email), '') is not null
  on conflict (booking_id, event, recipient_email) do nothing;

  return new;
end;
$$;

revoke all on function public.notify_community_manager_booking_email() from public, anon, authenticated;

drop trigger if exists trg_notify_community_manager_booking_email on public.booking_email_outbox;
create trigger trg_notify_community_manager_booking_email
after insert on public.booking_email_outbox
for each row
when (new.event = 'request_received' and new.payload->>'internal' is distinct from 'true')
execute function public.notify_community_manager_booking_email();
