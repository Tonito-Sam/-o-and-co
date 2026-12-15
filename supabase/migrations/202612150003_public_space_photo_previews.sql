do $$
declare
  v_kyalami_id uuid;
begin
  select id
  into v_kyalami_id
  from public.branches
  where slug = 'kyalami'
    and status = 'live';

  if v_kyalami_id is null then
    raise exception 'The live Kyalami branch was not found.';
  end if;

  if exists (
    select 1
    from public.facility_spaces
    where branch_id = v_kyalami_id
      and lower(name) <> 'auditorium'
      and (
        lower(source_folder) = 'auditorium'
        or upper(code) = 'AUDITORIUM'
      )
  ) then
    raise exception 'The Kyalami auditorium source folder is assigned to another space.';
  end if;

  if not exists (
    select 1
    from public.facility_spaces
    where branch_id = v_kyalami_id
      and lower(name) = 'auditorium'
  ) then
    insert into public.facility_spaces (
      branch_id,
      code,
      name,
      category,
      status,
      source_folder,
      is_bookable
    )
    values (
      v_kyalami_id,
      'AUDITORIUM',
      'Auditorium',
      'meeting_room',
      'shared',
      'auditorium',
      true
    )
    on conflict do nothing;
  else
    update public.facility_spaces
    set category = 'meeting_room',
        status = 'shared',
        is_bookable = true
    where branch_id = v_kyalami_id
      and lower(name) = 'auditorium';
  end if;
end;
$$;

create or replace function public.get_public_booking_space_photos(p_space_id uuid)
returns table (
  object_path text,
  source_filename text,
  caption text,
  sort_order integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    photo.object_path,
    photo.source_filename,
    photo.caption,
    photo.sort_order
  from public.facility_space_photos photo
  join public.facility_spaces space on space.id = photo.space_id
  join public.branches branch on branch.id = space.branch_id
  where photo.space_id = p_space_id
    and branch.status = 'live'
    and space.status = 'shared'
    and space.is_bookable
  order by photo.sort_order, photo.source_filename;
$$;

revoke all on function public.get_public_booking_space_photos(uuid) from public;
grant execute on function public.get_public_booking_space_photos(uuid) to anon, authenticated;

create or replace function public.is_public_shared_facility_space_photo(p_object_path text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.facility_space_photos photo
    join public.facility_spaces space on space.id = photo.space_id
    join public.branches branch on branch.id = space.branch_id
    where photo.object_path = p_object_path
      and branch.status = 'live'
      and space.status = 'shared'
      and space.is_bookable
  );
$$;

revoke all on function public.is_public_shared_facility_space_photo(text) from public;
grant execute on function public.is_public_shared_facility_space_photo(text) to anon, authenticated;

drop policy if exists facility_space_photos_public_shared_read on storage.objects;
create policy facility_space_photos_public_shared_read
  on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'facility-space-photos'
    and public.is_public_shared_facility_space_photo(name)
  );
