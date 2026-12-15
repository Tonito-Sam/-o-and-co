alter table public.cafe_orders
  add column if not exists customer_email text
    check (
      customer_email is null
      or (
        length(btrim(customer_email)) between 5 and 320
        and customer_email = lower(btrim(customer_email))
        and customer_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      )
    );

create table if not exists public.cafe_order_email_outbox (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.cafe_orders(id) on delete cascade,
  event text not null check (event in ('queued', 'accepted', 'preparing', 'ready', 'collected')),
  recipient_email text not null check (
    length(btrim(recipient_email)) between 5 and 320
    and recipient_email = lower(btrim(recipient_email))
    and recipient_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (order_id, event, recipient_email)
);

create index if not exists idx_cafe_order_email_outbox_pending
  on public.cafe_order_email_outbox(status, created_at)
  where status in ('pending', 'failed');

alter table public.cafe_order_email_outbox enable row level security;
revoke all on public.cafe_order_email_outbox from public, anon, authenticated;
grant all on public.cafe_order_email_outbox to service_role;

create or replace function public.set_cafe_order_customer_email(_order_id uuid, _email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := nullif(lower(btrim(coalesce(_email, ''))), '');
  v_order public.cafe_orders%rowtype;
begin
  if v_user_id is null then
    raise exception 'Sign in to update café order contact details.';
  end if;
  if v_email is not null and (
    length(v_email) > 320
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ) then
    raise exception 'Enter a valid customer email address.';
  end if;

  select * into v_order
  from public.cafe_orders
  where id = _order_id
  for update;
  if not found
    or v_order.order_source <> 'cafe_assisted'
    or not (
      v_order.created_by = v_user_id
      or v_order.profile_id = v_user_id
      or public.can_manage_cafe_branch(v_user_id, v_order.branch_id)
    ) then
    raise exception 'You cannot update this café order.';
  end if;

  update public.cafe_orders
  set customer_email = v_email
  where id = _order_id;
end;
$$;

revoke all on function public.set_cafe_order_customer_email(uuid, text) from public, anon;
grant execute on function public.set_cafe_order_customer_email(uuid, text) to authenticated;

create or replace function public.can_deliver_cafe_order_email(_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.cafe_orders order_row
    where order_row.id = _order_id
      and (
        order_row.profile_id = auth.uid()
        or order_row.staff_profile_id = auth.uid()
        or public.can_manage_cafe_branch(auth.uid(), order_row.branch_id)
        or public.has_role(auth.uid(), 'finance')
        or (
          order_row.organization_id is not null
          and exists (
            select 1
            from public.organization_members member
            where member.organization_id = order_row.organization_id
              and member.user_id = auth.uid()
              and member.role = 'admin'
              and member.status = 'active'
          )
        )
      )
  );
$$;

revoke all on function public.can_deliver_cafe_order_email(uuid) from public, anon;
grant execute on function public.can_deliver_cafe_order_email(uuid) to authenticated, service_role;

drop policy if exists cafe_orders_read on public.cafe_orders;
create policy cafe_orders_read on public.cafe_orders
  for select to authenticated
  using (
    profile_id = auth.uid()
    or staff_profile_id = auth.uid()
    or public.can_manage_cafe_branch(auth.uid(), branch_id)
    or public.has_role(auth.uid(), 'finance')
    or (
      (account_type is null or account_type = 'tenant_walk_in')
      and exists (
        select 1
        from public.organization_members member
        where member.user_id = auth.uid()
          and member.organization_id = cafe_orders.organization_id
          and member.role = 'admin'
          and member.status = 'active'
      )
    )
  );

create or replace function public.queue_cafe_order_customer_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event text := lower(new.status);
  v_order_number text := upper(left(replace(new.id::text, '-', ''), 8));
begin
  if tg_op = 'UPDATE'
    and new.status is not distinct from old.status
    and new.customer_email is not distinct from old.customer_email then
    return new;
  end if;
  if v_event not in ('queued', 'accepted', 'preparing', 'ready', 'collected') then
    return new;
  end if;

  insert into public.cafe_order_email_outbox(order_id, event, recipient_email, payload)
  select distinct
    new.id,
    v_event,
    lower(btrim(candidate.email)),
    jsonb_build_object(
      'order_number', v_order_number,
      'status', v_event,
      'item', new.item,
      'items', new.items,
      'amount_zar', new.amount_zar,
      'branch_id', new.branch_id,
      'organization_name', new.organization_name,
      'purchaser_name', new.purchaser_name
    )
  from (
    select new.customer_email as email
    union
    select profile.email
    from public.profiles profile
    where profile.id = new.profile_id
      and new.order_source <> 'cafe_assisted'
    union
    select profile.email from public.profiles profile where profile.id = new.staff_profile_id
    union
    select profile.email
    from public.organization_members member
    join public.profiles profile on profile.id = member.user_id
    where member.organization_id = new.organization_id
      and member.status = 'active'
  ) candidate
  where candidate.email is not null
    and length(btrim(candidate.email)) between 5 and 320
    and btrim(candidate.email) ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  on conflict (order_id, event, recipient_email) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_queue_cafe_order_customer_email on public.cafe_orders;
create trigger trg_queue_cafe_order_customer_email
after insert or update of status, customer_email on public.cafe_orders
for each row execute function public.queue_cafe_order_customer_email();
revoke all on function public.queue_cafe_order_customer_email() from public, anon, authenticated;

create or replace function public.notify_cafe_order_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_number text := upper(left(replace(new.id::text, '-', ''), 8));
  v_status_label text := initcap(replace(lower(new.status), '_', ' '));
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  if lower(new.status) not in ('queued', 'accepted', 'preparing', 'ready', 'collected') then
    return new;
  end if;

  insert into public.notifications(profile_id, title, body, url)
  select distinct recipient.profile_id,
    'Café order ' || v_status_label,
    'Order #' || v_order_number || ' is now ' || lower(v_status_label) || '.',
    '/cafe?view=orders'
  from (
    select case when new.order_source <> 'cafe_assisted' then new.profile_id end as profile_id
    union
    select new.staff_profile_id
    union
    select member.user_id
    from public.organization_members member
    where member.organization_id = new.organization_id
      and member.status = 'active'
  ) recipient
  where recipient.profile_id is not null;

  return new;
end;
$$;

drop trigger if exists trg_notify_cafe_order_status on public.cafe_orders;
create trigger trg_notify_cafe_order_status
after insert or update of status on public.cafe_orders
for each row execute function public.notify_cafe_order_status();
revoke all on function public.notify_cafe_order_status() from public, anon, authenticated;

create or replace function public.notify_cafe_managers_new_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch_name text;
  v_order_number text := upper(left(replace(new.id::text, '-', ''), 8));
begin
  if tg_op = 'UPDATE' then
    if old.status = 'queued' or new.status <> 'queued' then
      return new;
    end if;
  elsif new.status <> 'queued' then
    return new;
  end if;
  if new.branch_id is null then
    return new;
  end if;

  select name into v_branch_name
  from public.branches
  where id = new.branch_id;

  insert into public.notifications(profile_id, title, body, url)
  select distinct assigned.user_id,
    'New café order · ' || coalesce(v_branch_name, 'Branch'),
    'Order #' || v_order_number || ' · ' || coalesce(new.purchaser_name, 'Customer')
      || ' · ' || left(new.item, 220) || ' · R' || to_char(coalesce(new.amount_zar, 0), 'FM999G999G990'),
    '/cafe?view=kitchen'
  from public.user_roles assigned
  where (
      assigned.role::text = 'cafe_manager'
      and assigned.branch_id = new.branch_id
    )
    or (
      assigned.role::text in ('branch_manager', 'community_manager')
      and public.is_branch_manager(assigned.user_id, new.branch_id)
    )
    or (
      assigned.role::text in ('superadmin', 'group_admin', 'group_ceo')
      and (assigned.branch_id is null or assigned.branch_id = new.branch_id)
    )
    or public.is_platform_admin(assigned.user_id);

  return new;
end;
$$;

drop trigger if exists trg_notify_cafe_managers_new_order on public.cafe_orders;
create trigger trg_notify_cafe_managers_new_order
after insert or update of status on public.cafe_orders
for each row execute function public.notify_cafe_managers_new_order();
revoke all on function public.notify_cafe_managers_new_order() from public, anon, authenticated;

notify pgrst, 'reload schema';
