alter table public.facility_spaces
  add column if not exists capacity integer,
  add column if not exists area_sqm numeric(10, 2);

alter table public.facility_spaces
  drop constraint if exists facility_spaces_capacity_positive,
  add constraint facility_spaces_capacity_positive
    check (capacity is null or capacity > 0),
  drop constraint if exists facility_spaces_area_sqm_positive,
  add constraint facility_spaces_area_sqm_positive
    check (area_sqm is null or area_sqm > 0);

with source(branch_slug, office_number, capacity, area_sqm) as (
  values
    ('kyalami', '101', 3, 13.00::numeric),
    ('kyalami', '102', 3, 11.00::numeric),
    ('kyalami', '103', 3, 11.00::numeric),
    ('kyalami', '104', 4, 15.00::numeric),
    ('kyalami', '105', 3, 12.00::numeric),
    ('kyalami', '106', 3, 13.00::numeric),
    ('kyalami', '107', 8, 32.00::numeric),
    ('kyalami', '108', 14, 55.00::numeric),
    ('kyalami', '109', 15, 58.00::numeric),
    ('kyalami', '110', 15, 58.00::numeric),
    ('kyalami', '111', 8, 30.00::numeric),
    ('kyalami', '201', 10, 38.00::numeric),
    ('kyalami', '202', 10, 38.00::numeric),
    ('kyalami', '203', 3, 11.00::numeric),
    ('kyalami', '204', 9, 37.00::numeric),
    ('kyalami', '205', 1, 4.00::numeric),
    ('kyalami', '206', 1, 4.00::numeric),
    ('kyalami', '207', 2, 9.00::numeric),
    ('kyalami', '208', 2, 9.00::numeric),
    ('kyalami', '209', 3, 11.00::numeric),
    ('kyalami', '210', 3, 13.00::numeric),
    ('kyalami', '211', 4, 14.00::numeric),
    ('kyalami', '212', 4, 14.00::numeric),
    ('kyalami', '213', 6, 24.00::numeric),
    ('kyalami', '301', 1, 5.00::numeric),
    ('kyalami', '302', 1, 5.00::numeric),
    ('kyalami', '303', 1, 5.00::numeric),
    ('kyalami', '304', 1, 5.00::numeric),
    ('kyalami', '305', 1, 2.00::numeric),
    ('kyalami', '306', 3, 15.00::numeric),
    ('kyalami', '308+313', 18, 73.00::numeric),
    ('kyalami', '309', 2, 6.00::numeric),
    ('kyalami', '310', 2, 7.00::numeric),
    ('kyalami', '311', 2, 8.00::numeric),
    ('kyalami', '312', 8, 31.00::numeric),
    ('kyalami', '308 313', 18, 73.00::numeric),
    ('kyalami', '314', 7, 28.00::numeric),
    ('kyalami', '315', 6, 25.00::numeric),
    ('kyalami', '316', 6, 23.00::numeric),
    ('kyalami', '317', 6, 23.00::numeric),
    ('kyalami', '318', 6, 26.00::numeric),
    ('kyalami', '319', 3, 11.00::numeric),
    ('kyalami', '320', 3, 11.00::numeric),
    ('kyalami', '321', 10, 43.00::numeric),
    ('kyalami', '322', 10, 43.00::numeric),
    ('kyalami', '323', 5, 21.00::numeric),
    ('kyalami', '324', 17, 69.00::numeric),
    ('kyalami', '401', 8, 33.00::numeric),
    ('kyalami', '402', null, 26.00::numeric),
    ('kyalami', '403', 7, 26.00::numeric),
    ('kyalami', '404', 7, 26.00::numeric),
    ('kyalami', '405', 22, 75.00::numeric),
    ('kyalami', '406', 35, 139.00::numeric),
    ('kyalami', '407', 9, 34.00::numeric),
    ('rosebank', '100', 10, 137.00::numeric),
    ('rosebank', '100.1', null, 32.00::numeric),
    ('rosebank', '101', 17, 66.00::numeric),
    ('rosebank', '102', 5, 20.00::numeric),
    ('rosebank', '103', 11, 45.00::numeric),
    ('rosebank', '104', 5, 20.00::numeric),
    ('rosebank', '105', 3, 13.10::numeric),
    ('rosebank', '106', 3, 10.00::numeric),
    ('rosebank', '107', 3, 11.00::numeric),
    ('rosebank', '108', 5, 20.00::numeric),
    ('rosebank', '109', 3, 10.80::numeric),
    ('rosebank', '110', 4, 16.00::numeric),
    ('rosebank', '111', 3, 11.00::numeric),
    ('rosebank', '112', 4, 16.00::numeric),
    ('rosebank', '113', 3, 10.00::numeric),
    ('rosebank', '114', 4, 16.00::numeric),
    ('rosebank', '115', 8, 32.70::numeric),
    ('rosebank', '116', 9, 36.16::numeric),
    ('rosebank', '117', 16, 64.00::numeric),
    ('rosebank', '118', 3, 10.50::numeric),
    ('rosebank', '119', 3, 12.00::numeric),
    ('rosebank', '120', 3, 10.00::numeric),
    ('rosebank', '121', 6, 25.00::numeric),
    ('rosebank', '122', 3, 11.00::numeric),
    ('rosebank', '123', 10, 39.00::numeric),
    ('rosebank', '124', 10, 40.00::numeric),
    ('rosebank', '125', 14, 56.00::numeric),
    ('rosebank', '201', 18, 70.00::numeric),
    ('rosebank', '201B', 13, 50.80::numeric),
    ('rosebank', '202', 19, 76.00::numeric),
    ('rosebank', '201+203', 99, 397.00::numeric)
)
update public.facility_spaces space
set capacity = coalesce(space.capacity, source.capacity),
    area_sqm = coalesce(space.area_sqm, source.area_sqm),
    metadata = space.metadata || jsonb_build_object(
      'measurements_source', 'Office and Co Office Numbers.pdf'
    )
from source
join public.branches branch on branch.slug = source.branch_slug
where space.branch_id = branch.id
  and space.category = 'office'
  and space.office_number = source.office_number;

update public.facility_spaces space
set capacity = null,
    area_sqm = null,
    metadata = (space.metadata - 'measurements_source' - 'measurement_source_note')
      || jsonb_build_object(
        'measurement_source_conflict',
        'The source lists offices 201 and 324 separately, but the current inventory has one combined 201 324 record. Dimensions were not summed; confirm the match.'
    )
from public.branches branch
where branch.slug = 'kyalami'
  and space.branch_id = branch.id
  and space.category = 'office'
  and space.office_number = '201 324';

update public.facility_spaces space
set metadata = space.metadata || jsonb_build_object(
  'capacity_source_conflict',
  'The PDF OCR shows "g" desks; the supplied extraction assumes 3. Confirm the desk count.'
)
from public.branches branch
where branch.slug = 'rosebank'
  and space.branch_id = branch.id
  and space.category = 'office'
  and space.office_number = '118';

update public.facility_spaces space
set capacity = null,
    area_sqm = null,
    metadata = (space.metadata - 'measurements_source')
      || jsonb_build_object(
        'measurement_source_conflict',
        'The source lists a vacant combined office 201+203; its exact match is not present in the current inventory.'
      )
from public.branches branch
where branch.slug = 'rosebank'
  and space.branch_id = branch.id
  and space.category = 'office'
  and space.office_number = '203'
  and space.metadata->>'measurements_source' = 'Office and Co Office Numbers.pdf';

update public.facility_spaces space
set status = 'needs_review',
    metadata = space.metadata || jsonb_build_object(
      'status_source_conflict',
      'The supplied office list names Amaphindela Trading Services, but the current inventory marks this office vacant. Confirm occupancy before making it requestable.'
    )
from public.branches branch
where branch.slug = 'kyalami'
  and space.branch_id = branch.id
  and space.category = 'office'
  and space.office_number = '323'
  and space.status = 'vacant';

alter table public.bookings
  add column if not exists facility_space_id uuid
    references public.facility_spaces(id) on delete set null;

create index if not exists idx_bookings_facility_space_id
  on public.bookings(facility_space_id)
  where facility_space_id is not null;

create or replace function public.get_public_booking_spaces()
returns table (
  id uuid,
  branch_id uuid,
  branch_name text,
  space_name text,
  category text,
  status text,
  capacity integer,
  area_sqm numeric,
  can_tour boolean,
  can_request boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    space.id,
    branch.id,
    branch.name,
    space.name,
    space.category,
    space.status,
    space.capacity,
    space.area_sqm,
    (space.status = 'shared' or (space.status = 'vacant' and space.category = 'office')),
    (
      (space.status = 'shared' and (space.category = 'meeting_room' or space.is_bookable))
      or (space.status = 'vacant' and space.category = 'office')
    )
  from public.facility_spaces space
  join public.branches branch on branch.id = space.branch_id
  where branch.status = 'live'
    and (
      space.status = 'shared'
      or (space.status = 'vacant' and space.category = 'office')
    )
  order by branch.name, space.name;
$$;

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
  if p_request_type is null or p_request_type not in ('tour', 'space') then
    raise exception 'Choose a tour or a space request.';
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
  for share of space;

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
      (v_space.status = 'shared' and (v_space.category = 'meeting_room' or v_space.is_bookable))
      or (v_space.status = 'vacant' and v_space.category = 'office')
    ) then
    raise exception 'This space is not currently available for requests.';
  end if;
  if p_request_type = 'space'
    and v_space.capacity is not null
    and p_guests > v_space.capacity then
    raise exception 'This space can accommodate up to % people.', v_space.capacity;
  end if;

  v_request_type_label := case
    when p_request_type = 'tour' then 'Tour · ' || v_space.name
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

revoke all on function public.get_public_booking_spaces() from public;
grant execute on function public.get_public_booking_spaces() to anon, authenticated;

revoke all on function public.create_public_facility_request(
  uuid, text, text, text, text, text, date, time, time, integer, text
) from public;
grant execute on function public.create_public_facility_request(
  uuid, text, text, text, text, text, date, time, time, integer, text
) to anon, authenticated;

notify pgrst, 'reload schema';
