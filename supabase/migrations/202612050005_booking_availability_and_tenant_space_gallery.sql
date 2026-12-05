drop policy if exists facility_space_photos_storage_read on storage.objects;
create policy facility_space_photos_storage_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'facility-space-photos'
    and exists (
      select 1
      from public.branches branch
      join public.facility_spaces space
        on space.branch_id = branch.id
       and space.id::text = (storage.foldername(objects.name))[2]
      where branch.slug = (storage.foldername(objects.name))[1]
        and (
          public.can_manage_facility_branch(auth.uid(), branch.id)
          or public.can_access_reception_branch(auth.uid(), branch.id)
          or (
            space.status in ('vacant', 'shared')
            and exists (
              select 1
              from public.organization_members member
              where member.user_id = auth.uid()
                and member.status = 'active'
            )
          )
        )
    )
  );

create or replace function public.get_available_facility_space_gallery()
returns table (
  space_id uuid,
  branch_name text,
  space_name text,
  category text,
  status text,
  capacity integer,
  area_sqm numeric,
  photo_id uuid,
  object_path text,
  source_filename text,
  caption text,
  sort_order integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Sign in to view available-space photos.'; end if;
  if not exists (
    select 1
    from public.organization_members member
    where member.user_id = v_user_id and member.status = 'active'
  ) and not exists (
    select 1
    from public.branches branch
    where public.can_manage_facility_branch(v_user_id, branch.id)
       or public.can_access_reception_branch(v_user_id, branch.id)
  ) then
    raise exception 'You do not have access to available-space photos.';
  end if;

  return query
  select space.id, branch.name, space.name, space.category, space.status,
         space.capacity, space.area_sqm, photo.id, photo.object_path,
         photo.source_filename, photo.caption, photo.sort_order
  from public.facility_spaces space
  join public.branches branch on branch.id = space.branch_id and branch.status = 'live'
  join public.facility_space_photos photo on photo.space_id = space.id
  where space.status in ('vacant', 'shared')
    and (
      exists (
        select 1
        from public.organization_members member
        where member.user_id = v_user_id and member.status = 'active'
      )
      or public.can_manage_facility_branch(v_user_id, space.branch_id)
      or public.can_access_reception_branch(v_user_id, space.branch_id)
    )
  order by branch.name, space.name, photo.sort_order, photo.source_filename;
end;
$$;

revoke all on function public.get_available_facility_space_gallery() from public, anon;
grant execute on function public.get_available_facility_space_gallery() to authenticated;

create or replace function public.get_room_availability(
  p_room_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (starts_at timestamptz, ends_at timestamptz, status text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.organization_members
    where user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'An active organization membership is required.';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '8 days' then
    raise exception 'Choose an availability window of up to 7 days.';
  end if;
  if not exists (select 1 from public.rooms where id = p_room_id and is_active) then
    raise exception 'That room is not available for booking.';
  end if;

  return query
  select booking.starts_at, booking.ends_at,
         case booking.request_status
           when 'pending_review' then 'requested'
           when 'quoted' then 'quoted'
           when 'invoice_sent' then 'invoiced'
           when 'confirmed' then 'confirmed'
           else case booking.status::text
             when 'held' then 'requested'
             else booking.status::text
           end
         end::text
  from public.bookings booking
  where booking.room_id = p_room_id
    and (
      booking.request_status in ('pending_review', 'quoted', 'invoice_sent', 'confirmed')
      or (booking.request_status is null and booking.status::text in ('held', 'confirmed'))
    )
    and booking.starts_at < p_to and booking.ends_at > p_from
  order by booking.starts_at;
end;
$$;

revoke all on function public.get_room_availability(uuid, timestamptz, timestamptz) from public;
grant execute on function public.get_room_availability(uuid, timestamptz, timestamptz) to authenticated;

create or replace function public.guard_room_booking_conflict()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.room_id is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.room_id is not distinct from old.room_id
      and new.starts_at is not distinct from old.starts_at
      and new.ends_at is not distinct from old.ends_at
      and new.status is not distinct from old.status
      and new.request_status is not distinct from old.request_status then
      return new;
    end if;
  end if;
  if new.request_status is not null then
    if new.request_status not in ('pending_review', 'quoted', 'invoice_sent', 'confirmed') then
      return new;
    end if;
  elsif new.status::text not in ('held', 'confirmed') then
    return new;
  end if;

  perform 1 from public.rooms where id = new.room_id and is_active for update;
  if not found then raise exception 'That room is unavailable.'; end if;

  if exists (
    select 1
    from public.bookings booking
    where booking.room_id = new.room_id
      and booking.id is distinct from new.id
      and (
        booking.request_status in ('pending_review', 'quoted', 'invoice_sent', 'confirmed')
        or (booking.request_status is null and booking.status::text in ('held', 'confirmed'))
      )
      and booking.starts_at < new.ends_at
      and booking.ends_at > new.starts_at
  ) then
    raise exception 'That room is already booked for the selected time.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_room_booking_conflict on public.bookings;
create trigger trg_guard_room_booking_conflict
before insert or update of room_id, starts_at, ends_at, status, request_status
on public.bookings
for each row execute function public.guard_room_booking_conflict();
