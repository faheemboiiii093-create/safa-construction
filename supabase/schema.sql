create extension if not exists pgcrypto;

create table if not exists public.admin_profiles (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null unique check (lower(email) = 'safaconstruction62@gmail.com'),
  role text not null default 'admin' check (role = 'admin'),
  created_at timestamptz not null default now()
);

alter table public.admin_profiles
  add column if not exists role text not null default 'admin' check (role = 'admin');

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  email text not null unique,
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text not null default '',
  location text not null default '',
  project_type text not null default 'residential',
  status text not null default 'planning' check (status in ('planning', 'in_progress', 'completed')),
  progress integer not null default 0 check (progress between 0 and 100),
  published boolean not null default false,
  cover_image_url text not null default '',
  customer_id uuid references public.customers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text not null default '',
  starting_price numeric(14, 2),
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null default '' check (email = '' or email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  phone text not null,
  project_type text not null default '',
  location text not null default '',
  requirements text not null default '',
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  admin_notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.estimates (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null default '' check (email = '' or email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  phone text not null,
  area integer not null check (area between 300 and 50000),
  house_type text not null check (house_type in ('house', 'villa', 'duplex', 'residential-building')),
  floors integer not null check (floors between 1 and 4),
  quality text not null check (quality in ('basic', 'standard', 'premium', 'luxury')),
  location text not null default '',
  estimated_low numeric(14, 2) not null,
  estimated_high numeric(14, 2) not null,
  scope jsonb not null default '{}'::jsonb
    check (jsonb_typeof(scope) = 'object' and pg_column_size(scope) <= 12000),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  admin_notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.project_progress (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade,
  title text not null,
  details text not null default '',
  progress integer not null default 0 check (progress between 0 and 100),
  visible boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  alt_text text not null default '',
  image_url text not null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.website_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  public_visible boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.public_chat_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 1 check (request_count > 0)
);

create index if not exists public_chat_rate_limits_window_idx
  on public.public_chat_rate_limits (window_started_at);

create or replace function public.is_safa_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_profiles a
    where a.user_id = (select auth.uid())
      and lower(a.email) = 'safaconstruction62@gmail.com'
      and a.role = 'admin'
  );
$$;

create or replace function public.create_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(coalesce(new.email, '')) <> 'safaconstruction62@gmail.com' then
    insert into public.customers (auth_user_id, full_name, email, phone)
    values (
      new.id,
      coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Customer'),
      lower(new.email),
      coalesce(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), '')
    )
    on conflict (email) do update
      set auth_user_id = excluded.auth_user_id,
          updated_at = now();
  end if;
  return new;
end;
$$;

create or replace function public.sync_customer_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.customers
  set email = lower(new.email), updated_at = now()
  where auth_user_id = new.id
    and lower(coalesce(new.email, '')) <> 'safaconstruction62@gmail.com';
  return new;
end;
$$;

create or replace function public.get_my_project_updates()
returns table (id uuid, title text, details text, progress integer, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.details, p.progress, p.created_at
  from public.project_progress p
  join public.customers c on c.id = p.customer_id
  where c.auth_user_id = (select auth.uid())
  order by p.created_at desc;
$$;

revoke all on function public.get_my_project_updates() from public, anon;
grant execute on function public.get_my_project_updates() to authenticated;

create or replace function public.get_my_customer_profile()
returns table (id uuid, full_name text, email text, phone text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.full_name, c.email, c.phone
  from public.customers c
  where c.auth_user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.get_my_customer_profile() from public, anon;
grant execute on function public.get_my_customer_profile() to authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.consume_public_chat_limit(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_count integer;
begin
  if p_ip_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;

  insert into public.public_chat_rate_limits as limits (ip_hash, window_started_at, request_count)
  values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do update
    set window_started_at = case
          when limits.window_started_at < now() - interval '10 minutes' then now()
          else limits.window_started_at
        end,
        request_count = case
          when limits.window_started_at < now() - interval '10 minutes' then 1
          else limits.request_count + 1
        end
  returning request_count into current_count;

  delete from public.public_chat_rate_limits
  where window_started_at < now() - interval '1 day';

  return current_count <= 10;
end;
$$;

revoke all on function public.consume_public_chat_limit(text) from public, anon, authenticated;
grant execute on function public.consume_public_chat_limit(text) to service_role;

drop trigger if exists touch_customers_updated_at on public.customers;
create trigger touch_customers_updated_at before update on public.customers
  for each row execute procedure public.touch_updated_at();
drop trigger if exists touch_projects_updated_at on public.projects;
create trigger touch_projects_updated_at before update on public.projects
  for each row execute procedure public.touch_updated_at();
drop trigger if exists touch_services_updated_at on public.services;
create trigger touch_services_updated_at before update on public.services
  for each row execute procedure public.touch_updated_at();
drop trigger if exists touch_website_settings_updated_at on public.website_settings;
create trigger touch_website_settings_updated_at before update on public.website_settings
  for each row execute procedure public.touch_updated_at();

drop trigger if exists on_auth_user_created_safa_customer on auth.users;
create trigger on_auth_user_created_safa_customer
  after insert on auth.users
  for each row execute procedure public.create_customer_profile();
drop trigger if exists on_auth_user_email_updated_safa_customer on auth.users;
create trigger on_auth_user_email_updated_safa_customer
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute procedure public.sync_customer_email();

alter table public.admin_profiles enable row level security;
alter table public.customers enable row level security;
alter table public.projects enable row level security;
alter table public.services enable row level security;
alter table public.enquiries enable row level security;
alter table public.estimates enable row level security;
alter table public.project_progress enable row level security;
alter table public.gallery_images enable row level security;
alter table public.website_settings enable row level security;
alter table public.public_chat_rate_limits enable row level security;

revoke all on public.admin_profiles, public.customers, public.projects, public.services,
  public.enquiries, public.estimates, public.project_progress, public.gallery_images,
  public.website_settings, public.public_chat_rate_limits from anon, authenticated;

grant select (id, full_name, email, phone, created_at) on public.customers to authenticated;
grant select (id, title, slug, description, location, project_type, status, cover_image_url, created_at)
  on public.projects to anon, authenticated;
grant select on public.services, public.gallery_images, public.website_settings to anon, authenticated;
grant select (id, project_id, title, details, progress, created_at)
  on public.project_progress to anon, authenticated;
grant insert (full_name, email, phone, project_type, location, requirements)
  on public.enquiries to anon, authenticated;
grant insert (full_name, email, phone, area, house_type, floors, quality, location, estimated_low, estimated_high, scope)
  on public.estimates to anon, authenticated;
grant select, insert, update, delete on public.admin_profiles, public.customers,
  public.projects, public.services, public.enquiries, public.estimates,
  public.project_progress, public.gallery_images, public.website_settings,
  public.public_chat_rate_limits to service_role;

drop policy if exists "Admin profile is private" on public.admin_profiles;
create policy "Admin profile is private" on public.admin_profiles
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Customers can view their own profile" on public.customers;
create policy "Customers can view their own profile" on public.customers
  for select to authenticated using (auth_user_id = (select auth.uid()) or public.is_safa_admin());

drop policy if exists "Published projects are public" on public.projects;
create policy "Published projects are public" on public.projects
  for select to anon, authenticated using (published or public.is_safa_admin());

drop policy if exists "Published services are public" on public.services;
create policy "Published services are public" on public.services
  for select to anon, authenticated using (published or public.is_safa_admin());

drop policy if exists "Enquiries may be submitted" on public.enquiries;
create policy "Enquiries may be submitted" on public.enquiries
  for insert to anon, authenticated
  with check (
    char_length(trim(full_name)) between 1 and 100
    and char_length(trim(phone)) between 5 and 30
    and char_length(email) <= 150
    and char_length(requirements) <= 1500
  );
drop policy if exists "Enquiries are private" on public.enquiries;
create policy "Enquiries are private" on public.enquiries
  for select to authenticated using (public.is_safa_admin());

drop policy if exists "Estimates may be submitted" on public.estimates;
create policy "Estimates may be submitted" on public.estimates
  for insert to anon, authenticated
  with check (
    char_length(trim(full_name)) between 1 and 100
    and char_length(trim(phone)) between 5 and 30
    and char_length(email) <= 150
    and area between 300 and 50000
    and floors between 1 and 4
    and estimated_low >= 0
    and estimated_high >= estimated_low
    and jsonb_typeof(scope) = 'object'
    and pg_column_size(scope) <= 12000
  );
drop policy if exists "Estimates are private" on public.estimates;
create policy "Estimates are private" on public.estimates
  for select to authenticated using (public.is_safa_admin());

drop policy if exists "Published gallery images are public" on public.gallery_images;
create policy "Published gallery images are public" on public.gallery_images
  for select to anon, authenticated using (published or public.is_safa_admin());

drop policy if exists "Visible project progress is permitted" on public.project_progress;
create policy "Visible project progress is permitted" on public.project_progress
  for select to anon, authenticated using (
    public.is_safa_admin()
    or (
      visible
      and exists (select 1 from public.projects p where p.id = project_id and p.published)
    )
    or exists (
      select 1 from public.customers c
      where c.id = customer_id and c.auth_user_id = (select auth.uid())
    )
  );

drop policy if exists "Public website settings are permitted" on public.website_settings;
create policy "Public website settings are permitted" on public.website_settings
  for select to anon, authenticated using (public_visible or public.is_safa_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('safa-gallery', 'safa-gallery', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Published gallery objects are public" on storage.objects;
