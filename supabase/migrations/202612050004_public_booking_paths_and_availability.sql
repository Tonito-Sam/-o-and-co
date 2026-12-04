drop function if exists public.get_public_facility_space_availability(uuid, timestamptz, timestamptz);

create function public.get_public_facility_space_availability(
  p_space_id uuid,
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
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '31 days' then
    raise exception 'Choose an availability window of up to 31 days.';
  end if;
  if not exists (
    select 1
    from public.facility_spaces space
    join public.branches branch on branch.id = space.branch_id
    where space.id = p_space_id
      and branch.status = 'live'
      and (
        (space.status = 'shared' and (space.category = 'meeting_room' or (space.category = 'office' and space.is_bookable)))
        or (space.status = 'vacant' and space.category = 'office')
      )
  ) then
    raise exception 'That space is not available for public requests.';
  end if;

  return query
  select booking.starts_at, booking.ends_at,
         case booking.request_status
           when 'pending_review' then 'requested'
           when 'quoted' then 'quoted'
           else 'confirmed'
         end::text
  from public.bookings booking
  where booking.facility_space_id = p_space_id
    and booking.starts_at < p_to
    and booking.ends_at > p_from
    and (
      booking.request_status in ('pending_review', 'quoted', 'invoice_sent', 'confirmed')
      or (booking.request_status is null and booking.status::text in ('held', 'confirmed'))
    )
  union all
  select booking.starts_at, booking.ends_at, booking.status::text
  from public.branch_resource_bookings booking
  where booking.facility_space_id = p_space_id
    and booking.status::text in ('requested', 'quoted', 'confirmed')
    and booking.starts_at < p_to
    and booking.ends_at > p_from
  order by 1;
end;
$$;

revoke all on function public.get_public_facility_space_availability(uuid, timestamptz, timestamptz)
  from public;
grant execute on function public.get_public_facility_space_availability(uuid, timestamptz, timestamptz)
  to anon, authenticated;

create or replace function public.create_public_facility_request(
  p_space_id uuid,
  p_request_type text,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text,
  p_company_name text,
  p_booking_date date,
  p_starts_at time,
  p_ends_at time,
  p_guests integer,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space record;
  v_request jsonb;
  v_booking_id uuid;
  v_reference text;
  v_request_type_label text;
begin
  if p_request_type is null or p_request_type not in ('tour', 'space', 'lease') then
    raise exception 'Choose a tour, a space booking, or an office lease enquiry.';
  end if;

  select
    space.id,
    space.branch_id,
    branch.name as branch_name,
    space.name,
    space.category,
    space.status,
    space.is_bookable,
    space.capacity,
    space.area_sqm
  into v_space
  from public.facility_spaces space
  join public.branches branch on branch.id = space.branch_id
  where space.id = p_space_id
    and branch.status = 'live'
  for update of space;

  if not found then
    raise exception 'Choose an available space from the list.';
  end if;
  if p_request_type = 'tour'
    and not (
      v_space.status = 'shared'
      or (v_space.status = 'vacant' and v_space.category = 'office')
    ) then
    raise exception 'This space is not currently available for tours.';
  end if;
  if p_request_type = 'space'
    and not (
      (v_space.status = 'shared' and v_space.category = 'meeting_room')
      or (v_space.status = 'shared' and v_space.category = 'office' and v_space.is_bookable)
    ) then
    raise exception 'Choose a bookable boardroom or day office.';
  end if;
  if p_request_type = 'lease'
    and not (v_space.status = 'vacant' and v_space.category = 'office') then
    raise exception 'Choose an office currently available for lease.';
  end if;
  if p_request_type in ('space', 'lease')
    and v_space.category = 'office'
    and (p_starts_at <> time '00:00' or p_ends_at < time '23:59') then
    raise exception 'Office requests must reserve the full day.';
  end if;
  if p_request_type in ('space', 'lease')
    and v_space.capacity is not null
    and p_guests > v_space.capacity then
    raise exception 'This space can accommodate up to % people.', v_space.capacity;
  end if;

  v_request_type_label := case
    when p_request_type = 'tour' then 'Tour · ' || v_space.name
    when p_request_type = 'lease' then 'Lease enquiry · ' || v_space.name
    else v_space.name
  end;
  v_request := public.create_public_one_off_booking(
    p_contact_name,
    p_contact_email,
    p_contact_phone,
    p_company_name,
    v_space.branch_name,
    v_request_type_label,
    p_booking_date,
    p_starts_at,
    p_ends_at,
    p_guests,
    p_notes
  );
  v_booking_id := (v_request->>'booking_id')::uuid;
  v_reference := v_request->>'reference';

  update public.bookings
  set facility_space_id = v_space.id
  where id = v_booking_id;

  update public.booking_email_outbox
  set payload = payload || jsonb_build_object(
    'request_type', p_request_type,
    'space_name', v_space.name,
    'capacity', v_space.capacity,
    'area_sqm', v_space.area_sqm
  )
  where booking_id = v_booking_id
    and event = 'request_received';

  update public.notifications
  set body = body || format(
    ' · Capacity: %s · Area: %s',
    coalesce(v_space.capacity::text || ' people', 'not recorded'),
    coalesce(v_space.area_sqm::text || ' m²', 'not recorded')
  )
  where url = '/bookings'
    and body like v_reference || ' · %';

  return v_request || jsonb_build_object(
    'facility_space_id', v_space.id,
    'space_name', v_space.name,
    'capacity', v_space.capacity,
    'area_sqm', v_space.area_sqm
  );
end;
$$;

revoke all on function public.create_public_facility_request(
  uuid, text, text, text, text, text, date, time, time, integer, text
) from public;
grant execute on function public.create_public_facility_request(
  uuid, text, text, text, text, text, date, time, time, integer, text
) to anon, authenticated;

notify pgrst, 'reload schema';
