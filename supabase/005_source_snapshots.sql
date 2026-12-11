-- Last state read from sources that publish data without dates (e.g. the
-- feature gate schedule), so the agent can tell what changed. Written by the
-- server only (secret key); no policy, so no user can read or write it.
create table public.source_snapshots (
  url         text primary key,
  snapshot    jsonb not null,
  updated_at  timestamptz not null default now()
);
alter table public.source_snapshots enable row level security;
