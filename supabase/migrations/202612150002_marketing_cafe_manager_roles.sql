do $$
declare
  v_user_id uuid;
begin
  select id
  into v_user_id
  from public.profiles
  where lower(btrim(email)) = 'marketing@officeandco.co.za';

  if v_user_id is null then
    raise exception 'Marketing staff profile was not found.';
  end if;

  if not exists (select 1 from public.branches where status = 'live') then
    raise exception 'No live branches are available for the Cafe Manager role.';
  end if;

  insert into public.user_roles (user_id, role, branch_id)
  select v_user_id, 'cafe_manager'::public.app_role, branch.id
  from public.branches branch
  where branch.status = 'live'
  on conflict do nothing;
end;
$$;
