with source(branch_slug, space_name, capacity, conflict) as (
  values
    ('kyalami', 'Annex Meeting Room', 4, null::text),
    ('kyalami', 'Arcade Boardroom', 6, null::text),
    ('kyalami', 'Blue Room Boardroom', 6, null::text),
    ('kyalami', 'Conservatory Boardroom', 20, null::text),
    (
      'kyalami',
      'Serengeti Boardroom',
      14,
      'The workbook capacity column says 16, while its description says 14-seater. Confirm the final limit.'
    ),
    ('kyalami', 'Yellow Wood Boardroom', 6, null::text),
    ('rosebank', 'Main Boardroom', 16, null::text)
)
update public.facility_spaces space
set capacity = coalesce(space.capacity, source.capacity),
    metadata = space.metadata
      || jsonb_build_object(
        'measurements_source',
        'Office & Co Company Information Workspace OS.xlsx'
      )
      || case
        when source.conflict is null then '{}'::jsonb
        else jsonb_build_object('capacity_source_conflict', source.conflict)
      end
from source
join public.branches branch on branch.slug = source.branch_slug
where space.branch_id = branch.id
  and space.category = 'meeting_room'
  and space.name = source.space_name;

notify pgrst, 'reload schema';
