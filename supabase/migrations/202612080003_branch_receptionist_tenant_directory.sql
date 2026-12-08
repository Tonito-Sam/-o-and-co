create or replace function public.is_branch_receptionist(_user_id uuid, _branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select _branch_id is not null and exists (
    select 1
    from public.user_roles
    where user_id = _user_id
      and role::text = 'branch_receptionist'
      and branch_id = _branch_id
  );
$$;

revoke all on function public.is_branch_receptionist(uuid, uuid) from public;
grant execute on function public.is_branch_receptionist(uuid, uuid) to authenticated, service_role;

drop policy if exists tenants_branch_receptionist_read on public.tenants;
create policy tenants_branch_receptionist_read on public.tenants
  for select to authenticated
  using (public.is_branch_receptionist(auth.uid(), branch_id));

drop policy if exists organizations_branch_receptionist_read on public.organizations;
create policy organizations_branch_receptionist_read on public.organizations
  for select to authenticated
  using (public.is_branch_receptionist(auth.uid(), branch_id));

drop policy if exists companies_branch_receptionist_read on public.companies;
create policy companies_branch_receptionist_read on public.companies
  for select to authenticated
  using (
    exists (
      select 1
      from public.tenants
      where tenants.company_id = companies.id
        and public.is_branch_receptionist(auth.uid(), tenants.branch_id)
    )
  );

drop policy if exists organization_members_branch_receptionist_read on public.organization_members;
create policy organization_members_branch_receptionist_read on public.organization_members
  for select to authenticated
  using (
    exists (
      select 1
      from public.organizations
      where organizations.id = organization_members.organization_id
        and public.is_branch_receptionist(auth.uid(), organizations.branch_id)
    )
  );

drop policy if exists profiles_branch_receptionist_tenant_contact_read on public.profiles;
create policy profiles_branch_receptionist_tenant_contact_read on public.profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.organization_members
      join public.organizations on organizations.id = organization_members.organization_id
      where organization_members.user_id = profiles.id
        and organization_members.status = 'active'
        and (
          public.is_branch_receptionist(auth.uid(), organizations.branch_id)
          or public.is_branch_manager(auth.uid(), organizations.branch_id)
          or public.is_global_crm_staff(auth.uid())
          or public.is_global_tenant_staff(auth.uid())
        )
    )
  );
