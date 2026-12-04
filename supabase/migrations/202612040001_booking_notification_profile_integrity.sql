insert into public.profiles (id, email, full_name)
select
  assigned.user_id,
  auth_user.email,
  coalesce(nullif(btrim(auth_user.raw_user_meta_data->>'full_name'), ''), auth_user.email)
from public.user_roles assigned
join auth.users auth_user on auth_user.id = assigned.user_id
left join public.profiles profile on profile.id = assigned.user_id
where profile.id is null
  and assigned.role::text in (
    'group_admin',
    'group_ceo',
    'superadmin',
    'crm_manager',
    'branch_manager',
    'community_manager',
    'rosebank_sales',
    'sales_manager'
  )
on conflict do nothing;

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
  select distinct profile.id, 'New booking request · ' || branch.name,
    v_reference || ' · ' || v_space || ' · ' || to_char(new.starts_at at time zone 'Africa/Johannesburg', 'DD Mon YYYY HH24:MI'),
    '/bookings'
  from public.user_roles assigned
  join public.profiles profile on profile.id = assigned.user_id
  join public.branches branch on branch.id = v_branch_id
  where assigned.role::text in ('group_admin', 'group_ceo', 'superadmin', 'crm_manager')
     or (assigned.role::text in ('branch_manager', 'community_manager') and assigned.branch_id = v_branch_id)
     or (assigned.role::text = 'rosebank_sales' and assigned.branch_id = v_branch_id)
     or (assigned.role::text = 'sales_manager' and (assigned.branch_id = v_branch_id or assigned.branch_id is null));

  return new;
end;
$$;
