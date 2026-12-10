-- ============================================================
-- Binge Sync - Supabase Postgres Schema & Row-Level Security
-- Run this entire script in: Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. PROFILES (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text,
  avatar_url text,
  bio text default '',
  privacy text not null default 'public' check (privacy in ('public', 'friends', 'private')),
  pinned_favorites jsonb default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. TITLES (cached metadata from TMDB, Jikan, RAWG)
create table if not exists public.titles (
  id text primary key, -- e.g. 'anime-16498', 'movie-550', 'game-3498'
  external_id text not null,
  source text not null check (source in ('jikan', 'anilist', 'tmdb', 'rawg', 'igdb', 'sample')),
  type text not null check (type in ('anime', 'manga', 'movie', 'series', 'game')),
  title text not null,
  year int,
  cover_url text,
  synopsis text,
  genres text[] default '{}',
  episodes int,
  seasons int,
  runtime text,
  updated_at timestamptz not null default now()
);

-- 3. LIST ENTRIES (personal tracking per user + title)
create table if not exists public.list_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title_id text not null references public.titles(id) on delete cascade,
  status text not null check (status in (
    'plan-to-watch', 'watching', 'completed',
    'plan-to-play', 'playing', 'finished', 'dropped'
  )),
  rating numeric(3,1) check (rating is null or (rating >= 1 and rating <= 10)),
  progress numeric(6,1) default 0 check (progress >= 0),
  season_progress int default 1 check (season_progress >= 1),
  started_at date,
  finished_at date,
  notes text default '',
  updated_at timestamptz not null default now(),
  unique (user_id, title_id)
);

-- 4. FOLLOWS (friends / following)
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

-- 5. ACTIVITY FEED
create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null, -- e.g. 'added', 'completed', 'rated', 'watching'
  title_id text not null references public.titles(id) on delete cascade,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 6. RECOMMENDATIONS
create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  title_id text not null references public.titles(id) on delete cascade,
  note text default '',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 7. SHARED LISTS & ITEMS (with voting)
create table if not exists public.shared_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.shared_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shared_lists(id) on delete cascade,
  title_id text not null references public.titles(id) on delete cascade,
  added_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (list_id, title_id)
);

create table if not exists public.shared_list_votes (
  list_item_id uuid not null references public.shared_list_items(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (list_item_id, user_id)
);

-- ============================================================
-- AUTO-CREATE PROFILE ON SIGNUP
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  raw_name text;
  base_username text;
  clean_username text;
begin
  raw_name := coalesce(
    new.raw_user_meta_data->>'username',
    split_part(new.email, '@', 1),
    'binger'
  );
  base_username := lower(regexp_replace(raw_name, '[^a-zA-Z0-9_]', '_', 'g'));

  if exists (select 1 from public.profiles where username = base_username) then
    clean_username := base_username || '_' || substr(replace(new.id::text, '-', ''), 1, 4);
  else
    clean_username := base_username;
  end if;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    clean_username,
    coalesce(new.raw_user_meta_data->>'full_name', raw_name),
    'https://api.dicebear.com/7.x/avataaars/svg?seed=' || clean_username
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Lookup email by username for Username + Password login
create or replace function public.get_email_by_username(p_username text)
returns text
language sql
stable
security definer set search_path = public, auth
as $$
  select u.email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = lower(trim(p_username))
     or lower(p.display_name) = lower(trim(p_username))
  limit 1;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- ROW-LEVEL SECURITY (RLS)
-- ============================================================
alter table public.profiles enable row level security;
alter table public.titles enable row level security;
alter table public.list_entries enable row level security;
alter table public.follows enable row level security;
alter table public.activity enable row level security;
alter table public.recommendations enable row level security;
alter table public.shared_lists enable row level security;
alter table public.shared_list_items enable row level security;
alter table public.shared_list_votes enable row level security;

-- Helper: can viewer_id see target_id's data based on privacy?
create or replace function public.can_view_user(target_id uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target_id
      and (
        p.id = auth.uid()
        or p.privacy = 'public'
        or (
          p.privacy = 'friends'
          and exists (
            select 1 from public.follows f
            where f.follower_id = auth.uid() and f.following_id = p.id
          )
        )
      )
  );
$$;

-- PROFILES policies
create policy "Public or allowed profiles are viewable"
  on public.profiles for select
  using (public.can_view_user(id));

create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Ensure authenticated & anon roles have table permissions (RLS still enforces row ownership)
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;

-- TITLES policies (shared cache readable by all, insert/update by signed-in users)
create policy "Titles are readable by everyone"
  on public.titles for select
  using (true);

create policy "Authenticated users can cache titles"
  on public.titles for insert
  to authenticated
  with check (true);

create policy "Authenticated users can update cached titles"
  on public.titles for update
  to authenticated
  using (true);

-- LIST ENTRIES policies
create policy "View list entries if profile is viewable"
  on public.list_entries for select
  using (public.can_view_user(user_id));

create policy "Users can insert own list entries"
  on public.list_entries for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update own list entries"
  on public.list_entries for update
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can delete own list entries"
  on public.list_entries for delete
  to authenticated
  using (auth.uid() = user_id);

-- FOLLOWS policies
create policy "Follows are viewable by authenticated users"
  on public.follows for select
  to authenticated
  using (true);

create policy "Users can follow others"
  on public.follows for insert
  to authenticated
  with check (auth.uid() = follower_id);

create policy "Users can unfollow others"
  on public.follows for delete
  to authenticated
  using (auth.uid() = follower_id);

-- ACTIVITY policies
create policy "View activity if profile is viewable"
  on public.activity for select
  using (public.can_view_user(user_id));

create policy "Users can insert own activity"
  on public.activity for insert
  to authenticated
  with check (auth.uid() = user_id);

-- RECOMMENDATIONS policies
create policy "Users can view recommendations sent to or by them"
  on public.recommendations for select
  to authenticated
  using (auth.uid() = to_user or auth.uid() = from_user);

create policy "Users can send recommendations"
  on public.recommendations for insert
  to authenticated
  with check (auth.uid() = from_user);

create policy "Recipients can mark recommendations read"
  on public.recommendations for update
  to authenticated
  using (auth.uid() = to_user);

-- SHARED LISTS policies
create policy "Shared lists viewable by authenticated users"
  on public.shared_lists for select
  to authenticated
  using (true);

create policy "Authenticated users can create shared lists"
  on public.shared_lists for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "Owners can update or delete shared lists"
  on public.shared_lists for all
  to authenticated
  using (auth.uid() = owner_id);

create policy "Shared list items viewable by authenticated users"
  on public.shared_list_items for select
  to authenticated
  using (true);

create policy "Authenticated users can add to shared lists"
  on public.shared_list_items for insert
  to authenticated
  with check (auth.uid() = added_by);

create policy "Shared list votes viewable by authenticated users"
  on public.shared_list_votes for select
  to authenticated
  using (true);

create policy "Users can vote on shared list items"
  on public.shared_list_votes for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can remove own votes"
  on public.shared_list_votes for delete
  to authenticated
  using (auth.uid() = user_id);
