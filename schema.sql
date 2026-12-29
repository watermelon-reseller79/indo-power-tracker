-- Power plants table for Supabase.
-- Paste this whole file into the Supabase SQL Editor and run it.

create table if not exists public.power_plants (
  id bigserial primary key,
  name text not null,
  province text,
  fuel_type text,
  capacity_mw numeric,
  status text,
  latitude double precision,
  longitude double precision,
  operator text,
  has_data_issue boolean not null default false
);

-- Row Level Security: block all writes and reads from the public API by default.
alter table public.power_plants enable row level security;

-- Public read-only access.
create policy "Public read access on power_plants"
  on public.power_plants
  for select
  to public
  using (true);
