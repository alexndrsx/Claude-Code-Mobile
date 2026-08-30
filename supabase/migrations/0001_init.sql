-- Hot Wheels Vault — initial schema.
-- Run with: supabase db push   (or paste into the Supabase SQL editor)
--
-- Core separation: `vehicles` is a distinct Hot Wheels release/variation;
-- `collection_items` are the physical copies the user owns.
-- All tables are protected by Row Level Security: rows are only visible to
-- and writable by their owner (auth.uid() = user_id).

create extension if not exists "uuid-ossp";

-- ---------------------------------------------------------------------------
-- vehicles: a distinct Hot Wheels release/variation
-- ---------------------------------------------------------------------------
create table if not exists public.vehicles (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model_name text not null,
  manufacturer text,
  casting_name text,
  release_year integer,
  series_name text,
  collector_number text,
  series_number text,
  mainline_number text,
  colour text,
  wheel_type text,
  base_variation text,
  country text,
  category text,
  is_mainline boolean not null default false,
  is_premium boolean not null default false,
  is_treasure_hunt boolean not null default false,
  is_super_treasure_hunt boolean not null default false,
  is_chase boolean not null default false,
  is_zamac boolean not null default false,
  is_rlc boolean not null default false,
  is_error boolean not null default false,
  is_custom boolean not null default false,
  notes text,
  current_value numeric(12, 2),
  is_sample boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vehicles_user_idx on public.vehicles (user_id);
create index if not exists vehicles_user_deleted_idx
  on public.vehicles (user_id, deleted_at);

-- ---------------------------------------------------------------------------
-- collection_items: physical copies owned (one row per copy)
-- ---------------------------------------------------------------------------
create table if not exists public.collection_items (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  carded_or_loose text not null default 'carded'
    check (carded_or_loose in ('carded', 'loose')),
  condition text,
  card_condition text,
  purchase_price numeric(12, 2),
  purchase_date date,
  purchase_location text,
  storage_location text,
  notes text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists collection_items_user_idx
  on public.collection_items (user_id);
create index if not exists collection_items_vehicle_idx
  on public.collection_items (vehicle_id);

-- ---------------------------------------------------------------------------
-- vehicle_images: photos per vehicle (stored in the vehicle-images bucket)
-- ---------------------------------------------------------------------------
create table if not exists public.vehicle_images (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  storage_path text,
  image_url text,
  sort_order integer not null default 0,
  is_primary boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists vehicle_images_vehicle_idx
  on public.vehicle_images (vehicle_id);
create index if not exists vehicle_images_user_idx
  on public.vehicle_images (user_id);

-- ---------------------------------------------------------------------------
-- valuations: append-only value history (never overwrite history)
-- ---------------------------------------------------------------------------
create table if not exists public.valuations (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  value numeric(12, 2) not null,
  currency text not null default 'AUD',
  source text not null default 'manual',
  recorded_at timestamptz not null default now()
);

create index if not exists valuations_vehicle_idx
  on public.valuations (vehicle_id, recorded_at);
create index if not exists valuations_user_idx on public.valuations (user_id);

-- ---------------------------------------------------------------------------
-- wishlist_items: cars being hunted (optionally linked to a vehicle entry)
-- ---------------------------------------------------------------------------
create table if not exists public.wishlist_items (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  model_name text not null,
  release_year integer,
  series_name text,
  desired_variation text,
  target_price numeric(12, 2),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high', 'grail')),
  notes text,
  is_sample boolean not null default false,
  acquired_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists wishlist_items_user_idx
  on public.wishlist_items (user_id);

-- ---------------------------------------------------------------------------
-- storage_locations: user-managed names (Display Cabinet, Box A, ...)
-- ---------------------------------------------------------------------------
create table if not exists public.storage_locations (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create index if not exists storage_locations_user_idx
  on public.storage_locations (user_id);

-- ---------------------------------------------------------------------------
-- Row Level Security: owner-only access on every table
-- ---------------------------------------------------------------------------
alter table public.vehicles enable row level security;
alter table public.collection_items enable row level security;
alter table public.vehicle_images enable row level security;
alter table public.valuations enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.storage_locations enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'vehicles', 'collection_items', 'vehicle_images',
    'valuations', 'wishlist_items', 'storage_locations'
  ]
  loop
    execute format(
      'create policy "%s_select_own" on public.%I for select using (auth.uid() = user_id)',
      t, t
    );
    execute format(
      'create policy "%s_insert_own" on public.%I for insert with check (auth.uid() = user_id)',
      t, t
    );
    execute format(
      'create policy "%s_update_own" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t, t
    );
    execute format(
      'create policy "%s_delete_own" on public.%I for delete using (auth.uid() = user_id)',
      t, t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger vehicles_updated_at before update on public.vehicles
  for each row execute function public.set_updated_at();
create trigger collection_items_updated_at before update on public.collection_items
  for each row execute function public.set_updated_at();
create trigger wishlist_items_updated_at before update on public.wishlist_items
  for each row execute function public.set_updated_at();
