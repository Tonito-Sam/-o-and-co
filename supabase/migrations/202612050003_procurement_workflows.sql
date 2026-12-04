create or replace function public.assign_staff_role(
  p_user_id uuid,
  p_role text,
  p_branch_id uuid,
  p_assign boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.app_role;
begin
  if p_role not in (
    'branch_manager',
    'branch_receptionist',
    'cafe_manager',
    'community_manager',
    'rosebank_sales',
    'sales_manager',
    'crm_manager',
    'finance',
    'procurement'
  ) then
    raise exception 'This platform role cannot be assigned from this screen.';
  end if;

  if p_role in (
    'branch_manager',
    'branch_receptionist',
    'cafe_manager',
    'community_manager',
    'rosebank_sales'
  ) and p_branch_id is null then
    raise exception 'Choose a branch for this role.';
  end if;

  if p_role in ('sales_manager', 'crm_manager', 'finance', 'procurement')
    and p_branch_id is not null then
    raise exception 'This role has group-wide scope and cannot be assigned to one branch.';
  end if;

  if p_branch_id is not null and not exists (
    select 1 from public.branches where id = p_branch_id and status = 'live'
  ) then
    raise exception 'Choose a live branch.';
  end if;

  if p_assign and not exists (
    select 1
    from public.profiles
    where id = p_user_id
      and lower(btrim(split_part(coalesce(email, ''), '@', 2))) = 'officeandco.co.za'
  ) then
    raise exception 'Roles can only be assigned to Office & Co staff accounts.';
  end if;

  if not (public.is_platform_admin(auth.uid()) or public.has_role(auth.uid(), 'group_ceo')) then
    if p_role = 'procurement'
      or p_role not in ('branch_receptionist', 'cafe_manager', 'community_manager')
      or not public.is_branch_manager(auth.uid(), p_branch_id) then
      raise exception 'You can only assign branch receptionist, café or community managers in your own branch.';
    end if;
  end if;

  v_role := p_role::public.app_role;
  if p_assign then
    if not exists (
      select 1 from public.user_roles
      where user_id = p_user_id
        and role = v_role
        and coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid)
          = coalesce(p_branch_id, '00000000-0000-0000-0000-000000000000'::uuid)
    ) then
      insert into public.user_roles(user_id, role, branch_id)
      values (p_user_id, v_role, p_branch_id);
    end if;

    if v_role in (
      'branch_manager',
      'branch_receptionist',
      'cafe_manager',
      'community_manager',
      'rosebank_sales'
    ) then
      update public.profiles set work_branch_id = p_branch_id where id = p_user_id;
    end if;
  else
    delete from public.user_roles
    where user_id = p_user_id
      and role = v_role
      and coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid)
        = coalesce(p_branch_id, '00000000-0000-0000-0000-000000000000'::uuid);

    if v_role in (
      'branch_manager',
      'branch_receptionist',
      'cafe_manager',
      'community_manager',
      'rosebank_sales'
    ) then
      update public.profiles
      set work_branch_id = (
        select branch_id
        from public.user_roles
        where user_id = p_user_id
          and role::text in (
            'branch_manager',
            'branch_receptionist',
            'cafe_manager',
            'community_manager',
            'rosebank_sales'
          )
          and branch_id is not null
        order by id
        limit 1
      )
      where id = p_user_id;
    end if;
  end if;
end;
$$;

revoke all on function public.assign_staff_role(uuid, text, uuid, boolean) from public;
grant execute on function public.assign_staff_role(uuid, text, uuid, boolean) to authenticated;

create or replace function public.has_procurement_access(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_platform_admin(p_user_id)
    or public.has_role(p_user_id, 'group_ceo')
    or public.has_role(p_user_id, 'group_admin')
    or public.has_role(p_user_id, 'finance')
    or public.has_role(p_user_id, 'procurement');
$$;

revoke all on function public.has_procurement_access(uuid) from public;
grant execute on function public.has_procurement_access(uuid) to authenticated;

create table if not exists public.procurement_suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 180),
  category text,
  contact_name text,
  email text,
  phone text,
  notes text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.procurement_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default (
    'PR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  ),
  branch_id uuid not null references public.branches(id),
  title text not null check (length(btrim(title)) between 2 and 180),
  description text,
  quantity numeric(12, 2) not null check (quantity > 0),
  quantity_unit text not null default 'unit',
  estimated_amount_zar numeric(14, 2) not null check (estimated_amount_zar >= 0),
  needed_by date,
  status text not null default 'submitted'
    check (status in ('submitted', 'quoted', 'ordered', 'partially_received', 'received', 'cancelled')),
  requested_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.procurement_quotes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.procurement_requests(id) on delete cascade,
  supplier_id uuid not null references public.procurement_suppliers(id),
  quote_reference text,
  amount_zar numeric(14, 2) not null check (amount_zar > 0),
  valid_until date,
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.procurement_purchase_orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default (
    'PO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  ),
  request_id uuid not null references public.procurement_requests(id),
  quote_id uuid references public.procurement_quotes(id),
  supplier_id uuid not null references public.procurement_suppliers(id),
  quantity numeric(12, 2) not null check (quantity > 0),
  amount_zar numeric(14, 2) not null check (amount_zar > 0),
  expected_at date,
  status text not null default 'pending_approval'
    check (status in ('pending_approval', 'issued', 'partially_received', 'received', 'cancelled')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.procurement_receipts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.procurement_purchase_orders(id) on delete cascade,
  quantity_received numeric(12, 2) not null check (quantity_received > 0),
  notes text,
  received_by uuid not null default auth.uid() references auth.users(id),
  received_at timestamptz not null default now()
);

create table if not exists public.procurement_inventory (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id),
  request_id uuid not null unique references public.procurement_requests(id),
  item_name text not null,
  quantity_on_hand numeric(12, 2) not null default 0 check (quantity_on_hand >= 0),
  quantity_unit text not null,
  updated_at timestamptz not null default now()
);

create index if not exists procurement_requests_branch_status_idx
  on public.procurement_requests(branch_id, status, created_at desc);
create index if not exists procurement_quotes_request_idx
  on public.procurement_quotes(request_id, created_at desc);
create unique index if not exists procurement_purchase_orders_quote_uidx
  on public.procurement_purchase_orders(quote_id) where quote_id is not null;
create index if not exists procurement_orders_status_idx
  on public.procurement_purchase_orders(status, created_at desc);
create index if not exists procurement_receipts_order_idx
  on public.procurement_receipts(order_id, received_at desc);
create index if not exists procurement_inventory_branch_idx
  on public.procurement_inventory(branch_id, item_name);

alter table public.procurement_suppliers enable row level security;
alter table public.procurement_requests enable row level security;
alter table public.procurement_quotes enable row level security;
alter table public.procurement_purchase_orders enable row level security;
alter table public.procurement_receipts enable row level security;
alter table public.procurement_inventory enable row level security;

drop policy if exists "Procurement staff manage suppliers" on public.procurement_suppliers;
create policy "Procurement staff manage suppliers"
  on public.procurement_suppliers for all to authenticated
  using (public.has_procurement_access(auth.uid()))
  with check (public.has_procurement_access(auth.uid()));

drop policy if exists "Procurement staff manage requests" on public.procurement_requests;
create policy "Procurement staff manage requests"
  on public.procurement_requests for all to authenticated
  using (public.has_procurement_access(auth.uid()))
  with check (public.has_procurement_access(auth.uid()));

drop policy if exists "Procurement staff manage quotes" on public.procurement_quotes;
create policy "Procurement staff manage quotes"
  on public.procurement_quotes for all to authenticated
  using (public.has_procurement_access(auth.uid()))
  with check (public.has_procurement_access(auth.uid()));

drop policy if exists "Procurement staff manage purchase orders" on public.procurement_purchase_orders;
create policy "Procurement staff manage purchase orders"
  on public.procurement_purchase_orders for all to authenticated
  using (public.has_procurement_access(auth.uid()))
  with check (public.has_procurement_access(auth.uid()));

drop policy if exists "Procurement staff manage receipts" on public.procurement_receipts;
create policy "Procurement staff manage receipts"
  on public.procurement_receipts for all to authenticated
  using (public.has_procurement_access(auth.uid()))
  with check (public.has_procurement_access(auth.uid()));

drop policy if exists "Procurement staff view inventory" on public.procurement_inventory;
create policy "Procurement staff view inventory"
  on public.procurement_inventory for select to authenticated
  using (public.has_procurement_access(auth.uid()));

grant select, insert on
  public.procurement_suppliers,
  public.procurement_requests,
  public.procurement_quotes,
  public.procurement_purchase_orders
to authenticated;
grant select on public.procurement_receipts to authenticated;
grant select on public.procurement_inventory to authenticated;
revoke insert, update, delete on public.procurement_receipts from authenticated;
revoke insert, update, delete on public.procurement_inventory from authenticated;

create or replace function public.prevent_procurement_order_issue()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.status <> 'pending_approval' then
    raise exception 'New purchase orders must remain pending approval.';
  end if;
  if new.status = 'issued' then
    raise exception 'Purchase order issuing is disabled until approval authority is configured.';
  end if;
  return new;
end;
$$;

drop trigger if exists procurement_order_issue_requires_policy
  on public.procurement_purchase_orders;
create trigger procurement_order_issue_requires_policy
  before insert or update of status on public.procurement_purchase_orders
  for each row execute function public.prevent_procurement_order_issue();

create or replace function public.record_procurement_receipt(
  p_order_id uuid,
  p_quantity numeric,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.procurement_purchase_orders%rowtype;
  v_received numeric(12, 2);
  v_next_status text;
begin
  if not public.has_procurement_access(auth.uid()) then
    raise exception 'Procurement access is required to record deliveries.';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Received quantity must be greater than zero.';
  end if;

  select * into v_order
  from public.procurement_purchase_orders
  where id = p_order_id
  for update;
  if not found then
    raise exception 'Purchase order not found.';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'A cancelled purchase order cannot receive a delivery.';
  end if;

  select coalesce(sum(quantity_received), 0)
    into v_received
  from public.procurement_receipts
  where order_id = p_order_id;
  if v_received + p_quantity > v_order.quantity then
    raise exception 'The received quantity cannot exceed the purchase order quantity.';
  end if;

  insert into public.procurement_receipts(order_id, quantity_received, notes, received_by)
  values (p_order_id, p_quantity, nullif(btrim(p_notes), ''), auth.uid());

  insert into public.procurement_inventory(
    branch_id,
    request_id,
    item_name,
    quantity_on_hand,
    quantity_unit,
    updated_at
  )
  select
    request.branch_id,
    request.id,
    request.title,
    p_quantity,
    request.quantity_unit,
    now()
  from public.procurement_requests request
  where request.id = v_order.request_id
  on conflict (request_id) do update
  set quantity_on_hand = public.procurement_inventory.quantity_on_hand + excluded.quantity_on_hand,
      updated_at = now();

  v_next_status := case
    when v_received + p_quantity = v_order.quantity then 'received'
    else 'partially_received'
  end;
  update public.procurement_purchase_orders
  set status = v_next_status, updated_at = now()
  where id = p_order_id;
  update public.procurement_requests
  set status = v_next_status, updated_at = now()
  where id = v_order.request_id;
end;
$$;

revoke all on function public.record_procurement_receipt(uuid, numeric, text) from public;
grant execute on function public.record_procurement_receipt(uuid, numeric, text) to authenticated;
