-- Per-user preferences (alert language). Run after schema.sql.
create table public.profiles (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  language   text not null default 'en',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "own profile: read"   on public.profiles for select using (user_id = auth.uid());
create policy "own profile: insert" on public.profiles for insert with check (user_id = auth.uid());
create policy "own profile: update" on public.profiles for update using (user_id = auth.uid());
