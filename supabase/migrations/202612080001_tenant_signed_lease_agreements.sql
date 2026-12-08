create table if not exists public.tenant_lease_agreements (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  object_path text not null unique,
  file_name text not null check (length(btrim(file_name)) between 1 and 255),
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid references auth.users(id) on delete set null
);

create or replace function public.enforce_tenant_lease_agreement_metadata()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.object_path !~ (
    '^' || new.tenant_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]pdf$'
  ) then
    raise exception 'Lease agreements must be stored under their tenant ID using a UUID PDF filename.';
  end if;

  new.file_name := btrim(new.file_name);
  new.uploaded_at := now();
  new.uploaded_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists trg_enforce_tenant_lease_agreement_metadata
  on public.tenant_lease_agreements;
create trigger trg_enforce_tenant_lease_agreement_metadata
  before insert or update on public.tenant_lease_agreements
  for each row execute function public.enforce_tenant_lease_agreement_metadata();

alter table public.tenant_lease_agreements enable row level security;

drop policy if exists tenant_lease_agreements_read on public.tenant_lease_agreements;
create policy tenant_lease_agreements_read on public.tenant_lease_agreements
  for select to authenticated
  using (
    exists (
      select 1
      from public.tenants tenant
      where tenant.id = tenant_id
        and (
          public.is_global_tenant_staff(auth.uid())
          or public.is_branch_manager(auth.uid(), tenant.branch_id)
        )
    )
  );

drop policy if exists tenant_lease_agreements_insert on public.tenant_lease_agreements;
create policy tenant_lease_agreements_insert on public.tenant_lease_agreements
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.tenants tenant
      where tenant.id = tenant_id
        and (
          public.is_global_tenant_staff(auth.uid())
          or public.is_branch_manager(auth.uid(), tenant.branch_id)
        )
    )
  );

drop policy if exists tenant_lease_agreements_update on public.tenant_lease_agreements;
create policy tenant_lease_agreements_update on public.tenant_lease_agreements
  for update to authenticated
  using (
    exists (
      select 1
      from public.tenants tenant
      where tenant.id = tenant_id
        and (
          public.is_global_tenant_staff(auth.uid())
          or public.is_branch_manager(auth.uid(), tenant.branch_id)
        )
    )
  )
  with check (
    exists (
      select 1
      from public.tenants tenant
      where tenant.id = tenant_id
        and (
          public.is_global_tenant_staff(auth.uid())
          or public.is_branch_manager(auth.uid(), tenant.branch_id)
        )
    )
  );

drop policy if exists tenant_lease_agreements_delete on public.tenant_lease_agreements;
create policy tenant_lease_agreements_delete on public.tenant_lease_agreements
  for delete to authenticated
  using (
    exists (
      select 1
      from public.tenants tenant
      where tenant.id = tenant_id
        and (
          public.is_global_tenant_staff(auth.uid())
          or public.is_branch_manager(auth.uid(), tenant.branch_id)
        )
    )
  );

grant select, insert, update, delete on public.tenant_lease_agreements to authenticated;
grant all on public.tenant_lease_agreements to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tenant-lease-agreements',
  'tenant-lease-agreements',
  false,
  26214400,
  array['application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists tenant_lease_agreements_storage_read on storage.objects;
create policy tenant_lease_agreements_storage_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'tenant-lease-agreements'
    and exists (
      select 1
      from public.tenants tenant
      where tenant.id::text = (storage.foldername(objects.name))[1]
        and (
          public.is_global_tenant_staff(auth.uid())
          or public.is_branch_manager(auth.uid(), tenant.branch_id)
        )
    )
  );

drop policy if exists tenant_lease_agreements_storage_insert on storage.objects;
create policy tenant_lease_agreements_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'tenant-lease-agreements'
    and exists (
      select 1
      from public.tenants tenant
      where tenant.id::text = (storage.foldername(objects.name))[1]
        and (
          public.is_global_tenant_staff(auth.uid())
          or public.is_branch_manager(auth.uid(), tenant.branch_id)
        )
    )
  );

drop policy if exists tenant_lease_agreements_storage_delete on storage.objects;
create policy tenant_lease_agreements_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'tenant-lease-agreements'
    and exists (
      select 1
      from public.tenants tenant
      where tenant.id::text = (storage.foldername(objects.name))[1]
        and (
          public.is_global_tenant_staff(auth.uid())
          or public.is_branch_manager(auth.uid(), tenant.branch_id)
        )
    )
  );
