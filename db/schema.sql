-- Applied automatically on server start when DATABASE_URL is set (idempotent). You can also paste it in the Supabase SQL editor.
create table if not exists listings (
  id bigserial primary key,
  title text not null,
  description text default '',
  city text not null,
  district text not null,
  property_type text not null check (property_type in ('apartment','villa','duplex','studio','townhouse')),
  area_sqm numeric not null check (area_sqm > 0),
  bedrooms int not null check (bedrooms >= 0),
  bathrooms int not null check (bathrooms >= 0),
  floor int default 0,
  year_built int,
  has_parking boolean default false,
  has_elevator boolean default false,
  has_garden boolean default false,
  has_pool boolean default false,
  asking_price numeric not null check (asking_price > 0),
  source text default 'manual',   -- 'manual' | 'ingest'
  created_at timestamptz default now()
);
create index if not exists listings_city_idx on listings(city, district);

create table if not exists estimates (
  id bigserial primary key,
  input jsonb not null,
  predicted_price numeric not null,
  low numeric,
  high numeric,
  model_version text not null,
  created_at timestamptz default now()
);
