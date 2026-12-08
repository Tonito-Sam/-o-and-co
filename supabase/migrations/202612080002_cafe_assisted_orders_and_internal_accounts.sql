alter table public.cafe_orders
  add column if not exists order_source text not null default 'app'
    check (order_source in ('app', 'cafe_assisted')),
  add column if not exists account_type text
    check (account_type is null or account_type in ('tenant_walk_in', 'guest_hospitality', 'ceo_owner', 'staff')),
  add column if not exists staff_profile_id uuid references public.profiles(id) on delete set null,
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_cafe_orders_branch_internal_created
  on public.cafe_orders(branch_id, account_type, created_at desc)
  where account_type is not null;

create table if not exists public.cafe_assisted_payment_details (
  order_id uuid primary key references public.cafe_orders(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);
alter table public.cafe_assisted_payment_details enable row level security;
revoke all on public.cafe_assisted_payment_details from public, anon, authenticated;
grant all on public.cafe_assisted_payment_details to service_role;

create or replace function public.get_cafe_assisted_staff(p_branch_id uuid)
returns table (id uuid, full_name text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to load café staff.';
  end if;
  if not exists (
    select 1 from public.branches
    where id = p_branch_id and status = 'live'
  ) then
    raise exception 'Choose an active café branch.';
  end if;
  if not public.has_role(auth.uid(), 'group_ceo')
    and not exists (
      select 1 from public.user_roles
      where user_id = auth.uid()
        and role::text = 'cafe_manager'
        and branch_id = p_branch_id
    ) then
    raise exception 'You cannot load staff for this café branch.';
  end if;

  return query
  select distinct profile.id,
    coalesce(nullif(btrim(profile.full_name), ''), profile.email, 'Office & Co staff')
  from public.user_roles assignment
  join public.profiles profile on profile.id = assignment.user_id
  where assignment.branch_id = p_branch_id
    and assignment.role::text in (
      'superadmin', 'group_admin', 'group_ceo', 'crm_manager',
      'sales_manager', 'rosebank_sales', 'branch_manager', 'branch_receptionist',
      'cafe_manager', 'community_manager', 'finance', 'procurement'
    )
  order by 2;
end;
$$;

revoke all on function public.get_cafe_assisted_staff(uuid) from public, anon;
grant execute on function public.get_cafe_assisted_staff(uuid) to authenticated;

create or replace function public.create_cafe_assisted_order(
  p_branch_id uuid,
  p_items jsonb,
  p_method text,
  p_request_id uuid,
  p_account_type text,
  p_customer_name text default null,
  p_organization_id uuid default null,
  p_staff_profile_id uuid default null,
  p_payment_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_branch_name text;
  v_organization_name text;
  v_purchaser_name text;
  v_payment_email text;
  v_item jsonb;
  v_product public.cafe_products%rowtype;
  v_product_id uuid;
  v_quantity integer;
  v_total bigint := 0;
  v_items jsonb := '[]'::jsonb;
  v_summary text := '';
  v_order public.cafe_orders%rowtype;
  v_staff_name text;
begin
  if v_user_id is null then
    raise exception 'Sign in before creating a café order.';
  end if;

  select name into v_branch_name
  from public.branches
  where id = p_branch_id and status = 'live';
  if not found then
    raise exception 'Choose an active café branch.';
  end if;
  if not public.has_role(v_user_id, 'group_ceo')
    and not exists (
      select 1 from public.user_roles
      where user_id = v_user_id
        and role::text = 'cafe_manager'
        and branch_id = p_branch_id
    ) then
    raise exception 'Only the assigned café manager can create counter orders for this branch.';
  end if;
  if p_request_id is null then
    raise exception 'An order request id is required.';
  end if;

  select * into v_order
  from public.cafe_orders
  where profile_id = v_user_id
    and checkout_request_id = p_request_id;
  if found then
    if v_order.order_source <> 'cafe_assisted'
      or v_order.branch_id is distinct from p_branch_id
      or v_order.method is distinct from p_method
      or v_order.account_type is distinct from p_account_type
      or v_order.staff_profile_id is distinct from p_staff_profile_id then
      raise exception 'Order request id was already used for a different order.';
    end if;
    return jsonb_build_object(
      'order_id', v_order.id,
      'branch_id', v_order.branch_id,
      'branch_name', v_branch_name,
      'organization_name', v_order.organization_name,
      'purchaser_name', v_order.purchaser_name,
      'items', v_order.items,
      'amount_zar', v_order.amount_zar,
      'method', v_order.method,
      'payment_status', v_order.payment_status,
      'created_at', v_order.created_at
    );
  end if;

  if p_account_type is null
    or p_account_type not in ('tenant_walk_in', 'guest_hospitality', 'ceo_owner', 'staff') then
    raise exception 'Choose a valid counter order account.';
  end if;
  if p_method is null then
    raise exception 'Choose a valid payment or account method.';
  end if;
  if p_account_type = 'tenant_walk_in' and p_method not in ('Cash', 'Paystack') then
    raise exception 'Walk-in tenant orders must be paid by cash or Paystack.';
  elsif p_account_type = 'guest_hospitality' and p_method <> 'Guest Hospitality' then
    raise exception 'Guest hospitality orders must use the guest hospitality account.';
  elsif p_account_type = 'ceo_owner' and p_method <> 'CEO Account' then
    raise exception 'CEO orders must use the CEO account.';
  elsif p_account_type = 'staff' and p_method <> 'Staff Account' then
    raise exception 'Staff orders must use a staff account.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Choose between 1 and 30 café items.';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_items) as entry(value)
    group by entry.value->>'product_id'
    having count(*) > 1
  ) then
    raise exception 'Each café product can appear only once in the order.';
  end if;

  if p_organization_id is not null then
    select name into v_organization_name
    from public.organizations
    where id = p_organization_id and branch_id = p_branch_id;
    if not found then
      raise exception 'Choose an organization from the selected branch.';
    end if;
    if p_account_type not in ('tenant_walk_in', 'guest_hospitality') then
      raise exception 'An organization can only be attached to a tenant or guest order.';
    end if;
  end if;
  if p_account_type <> 'staff' and p_staff_profile_id is not null then
    raise exception 'A staff member can only be selected for a staff account order.';
  end if;

  if p_account_type = 'tenant_walk_in' then
    v_purchaser_name := coalesce(nullif(btrim(p_customer_name), ''), v_organization_name);
    if v_purchaser_name is null then
      raise exception 'Enter the tenant name or choose their organization.';
    end if;
  elsif p_account_type = 'guest_hospitality' then
    v_purchaser_name := coalesce(nullif(btrim(p_customer_name), ''), 'Guest hospitality');
  elsif p_account_type = 'ceo_owner' then
    if p_customer_name is not null or p_organization_id is not null or p_staff_profile_id is not null then
      raise exception 'CEO account orders cannot be assigned to another customer.';
    end if;
    v_purchaser_name := 'CEO / Owner';
  else
    if p_staff_profile_id is null or p_customer_name is not null or p_organization_id is not null then
      raise exception 'Choose an Office & Co staff member for this account order.';
    end if;
    select coalesce(nullif(btrim(profile.full_name), ''), profile.email)
    into v_staff_name
    from public.profiles profile
    where profile.id = p_staff_profile_id
      and exists (
        select 1 from public.user_roles assignment
        where assignment.user_id = profile.id
          and assignment.branch_id = p_branch_id
          and assignment.role::text in (
            'superadmin', 'group_admin', 'group_ceo', 'crm_manager',
            'sales_manager', 'rosebank_sales', 'branch_manager', 'branch_receptionist',
            'cafe_manager', 'community_manager', 'finance', 'procurement'
          )
      );
    if v_staff_name is null then
      raise exception 'Choose an Office & Co staff member assigned to this branch.';
    end if;
    v_purchaser_name := v_staff_name;
  end if;

  if length(coalesce(p_customer_name, '')) > 160 then
    raise exception 'Customer or host name must be 160 characters or fewer.';
  end if;
  if p_method = 'Paystack' then
    v_payment_email := lower(btrim(coalesce(p_payment_email, '')));
    if v_payment_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
      raise exception 'Enter a valid customer email address for Paystack.';
    end if;
  else
    v_payment_email := null;
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(v_item->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(v_item->>'quantity', '') !~ '^[1-9][0-9]*$' then
      raise exception 'One or more café order items are invalid.';
    end if;

    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product
    from public.cafe_products
    where id = v_product_id
    for update;

    if not found or not v_product.is_active or not v_product.is_available
      or v_product.branch_id <> p_branch_id then
      raise exception 'A café item is no longer available at the selected branch.';
    end if;
    if v_product.track_inventory and v_product.stock_quantity < v_quantity then
      raise exception 'There is not enough stock for %.', v_product.name;
    end if;

    v_total := v_total + (v_product.price_zar::bigint * v_quantity);
    if v_total > 2147483647 then
      raise exception 'The café order total exceeds the supported amount.';
    end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'name', v_product.name,
      'qty', v_quantity,
      'price', v_product.price_zar,
      'image', v_product.image_url
    ));
    v_summary := concat_ws(', ', nullif(v_summary, ''), v_quantity || 'x ' || v_product.name);

    if v_product.track_inventory then
      update public.cafe_products
      set stock_quantity = stock_quantity - v_quantity,
          updated_by = v_user_id
      where id = v_product.id;
      insert into public.cafe_stock_movements (
        product_id, branch_id, quantity_change, reason, note, actor_id
      ) values (
        v_product.id, p_branch_id, -v_quantity, 'sale', 'Assisted café order', v_user_id
      );
    end if;
  end loop;

  insert into public.cafe_orders (
    branch_id, profile_id, item, amount_zar, method, status,
    organization_id, organization_name, purchaser_name, items,
    payment_status, checkout_request_id, order_source, account_type,
    staff_profile_id, created_by, paid_at
  ) values (
    p_branch_id, v_user_id, v_summary, v_total::integer, p_method,
    case when p_method = 'Paystack' then 'awaiting_payment' else 'queued' end,
    case when p_account_type = 'tenant_walk_in' then p_organization_id else null end,
    v_organization_name, v_purchaser_name, v_items,
    case
      when p_method = 'Paystack' then 'Pending verification'
      when p_account_type in ('guest_hospitality', 'ceo_owner', 'staff') then 'Internal account'
      else 'Paid'
    end,
    p_request_id, 'cafe_assisted', p_account_type,
    case when p_account_type = 'staff' then p_staff_profile_id else null end,
    v_user_id,
    case when p_method = 'Cash' then now() else null end
  ) returning * into v_order;

  if v_payment_email is not null then
    insert into public.cafe_assisted_payment_details (order_id, email)
    values (v_order.id, v_payment_email);
  end if;

  insert into public.audit_log (actor_id, entity, entity_id, action, diff)
  values (
    v_user_id, 'cafe_order', v_order.id, 'assisted_order_created',
    jsonb_build_object(
      'branch_id', p_branch_id,
      'amount_zar', v_total,
      'method', p_method,
      'account_type', p_account_type,
      'staff_profile_id', p_staff_profile_id
    )
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'branch_id', v_order.branch_id,
    'branch_name', v_branch_name,
    'organization_name', v_order.organization_name,
    'purchaser_name', v_order.purchaser_name,
    'items', v_order.items,
    'amount_zar', v_order.amount_zar,
    'method', v_order.method,
    'payment_status', v_order.payment_status,
    'created_at', v_order.created_at
  );
end;
$$;

revoke all on function public.create_cafe_assisted_order(uuid, jsonb, text, uuid, text, text, uuid, uuid, text) from public, anon;
grant execute on function public.create_cafe_assisted_order(uuid, jsonb, text, uuid, text, text, uuid, uuid, text) to authenticated;

drop policy if exists cafe_orders_read on public.cafe_orders;
create policy cafe_orders_read on public.cafe_orders for select to authenticated
  using (
    profile_id = auth.uid()
    or public.can_manage_cafe_branch(auth.uid(), branch_id)
    or public.has_role(auth.uid(), 'finance')
    or (
      (account_type is null or account_type = 'tenant_walk_in')
      and exists (
        select 1 from public.organization_members om
        where om.user_id = auth.uid()
          and om.organization_id = cafe_orders.organization_id
          and om.role = 'admin'
          and om.status = 'active'
      )
    )
  );

notify pgrst, 'reload schema';
