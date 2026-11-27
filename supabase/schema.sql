-- SolWatch database schema. Paste into Supabase > SQL Editor and run once.

-- Pages a user asked the agent to watch.
create table public.watches (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  url              text not null check (url ~* '^https?://'),
  label            text not null,
  active           boolean not null default true,
  last_checked_at  timestamptz,
  last_status      text,
  last_content_hash text,
  created_at       timestamptz not null default now(),
  unique (user_id, url)
);

-- One row per significant change the agent reported.
create table public.alerts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  watch_id      uuid not null references public.watches (id) on delete cascade,
  title         text not null,
  summary       text not null,
  severity      smallint not null check (severity between 1 and 3),
  category      text not null,
  diff          text,
  url_hash      text not null,
  content_hash  text not null,
  summary_hash  text not null,
  audio_path    text,
  tx_signature  text,
  alert_pda     text,
  errors        text[] not null default '{}',
  created_at    timestamptz not null default now()
);
create index alerts_user_created_idx on public.alerts (user_id, created_at desc);

-- Fictional protocol blog used for the live demo (public page /demo).
create table public.demo_posts (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text not null,
  created_at  timestamptz not null default now()
);

alter table public.watches    enable row level security;
alter table public.alerts     enable row level security;
alter table public.demo_posts enable row level security;

create policy "own watches: read"   on public.watches for select using (user_id = auth.uid());
create policy "own watches: insert" on public.watches for insert with check (user_id = auth.uid());
create policy "own watches: update" on public.watches for update using (user_id = auth.uid());
create policy "own watches: delete" on public.watches for delete using (user_id = auth.uid());

-- Alerts are written by the agent with the secret key; users only read theirs.
create policy "own alerts: read" on public.alerts for select using (user_id = auth.uid());

create policy "demo posts: public read" on public.demo_posts for select using (true);

-- Live feed in the dashboard.
alter publication supabase_realtime add table public.alerts;

-- Private bucket for spoken alerts; files live under <user_id>/<alert_id>.mp3.
insert into storage.buckets (id, name, public) values ('alert-audio', 'alert-audio', false)
on conflict (id) do nothing;

create policy "own audio: read" on storage.objects for select
  using (bucket_id = 'alert-audio' and (storage.foldername(name))[1] = auth.uid()::text);

insert into public.demo_posts (title, body) values (
  'Quillfern Finance v2 roadmap',
  'Quillfern is a fictional lending protocol on Solana. Today we are sharing our roadmap for the coming quarter: improved oracle coverage, a new risk dashboard, and community calls every two weeks.'
);
