alter table public.facility_booking_settings
  alter column included_hours_monthly set default 10;

update public.facility_booking_settings
set included_hours_monthly = 10,
    updated_at = now()
where id = 1
  and included_hours_monthly = 3;

update public.facility_spaces space
set is_bookable = true
from public.branches branch
where branch.id = space.branch_id
  and branch.status = 'live'
  and space.category = 'meeting_room'
  and space.status = 'shared'
  and not space.is_bookable;

drop function if exists public.get_available_facility_space_gallery();

create function public.get_available_facility_space_gallery()
returns table (
  space_id uuid,
  branch_id uuid,
  branch_name text,
  space_name text,
  category text,
  status text,
  is_bookable boolean,
  office_number text,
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
  select space.id, branch.id, branch.name, space.name, space.category, space.status,
         space.is_bookable, space.office_number, space.capacity, space.area_sqm,
         photo.id, photo.object_path, photo.source_filename, photo.caption, photo.sort_order
  from public.facility_spaces space
  join public.branches branch on branch.id = space.branch_id and branch.status = 'live'
  join public.facility_space_photos photo on photo.space_id = space.id
  where (
      (space.status = 'shared' and space.is_bookable)
      or (space.category = 'office' and space.status = 'vacant')
    )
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

create or replace function public.request_vacant_office_lease_quote(p_space_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_branch_id uuid;
  v_space_name text;
  v_office_number text;
  v_ticket_id uuid;
begin
  if v_user_id is null then raise exception 'Sign in to request an office quote.'; end if;
  if not exists (
    select 1
    from public.organization_members member
    where member.user_id = v_user_id and member.status = 'active'
  ) then
    raise exception 'An active organization membership is required.';
  end if;

  select space.branch_id, space.name, space.office_number
    into v_branch_id, v_space_name, v_office_number
  from public.facility_spaces space
  join public.branches branch on branch.id = space.branch_id and branch.status = 'live'
  where space.id = p_space_id
    and space.category = 'office'
    and space.status = 'vacant'
  for update of space;
  if not found then raise exception 'That office is no longer available.'; end if;

  insert into public.support_tickets (
    branch_id, raised_by, subject, body, priority, status
  )
  values (
    v_branch_id,
    v_user_id,
    'Vacant office lease quote: ' || v_space_name,
    'A tenant has requested a lease quote for '
      || v_space_name
      || case when v_office_number is null then '' else ' (office ' || v_office_number || ')' end
      || '. Please follow up with the tenant.',
    'medium',
    'open'
  )
  returning id into v_ticket_id;

  return v_ticket_id;
end;
$$;

revoke all on function public.request_vacant_office_lease_quote(uuid) from public, anon;
grant execute on function public.request_vacant_office_lease_quote(uuid) to authenticated;
