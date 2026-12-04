alter table public.union_station_requests
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users(id) on delete set null;

notify pgrst, 'reload schema';
