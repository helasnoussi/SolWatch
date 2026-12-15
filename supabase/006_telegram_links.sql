-- Personal Telegram alerts: which private chat with @SolWatchAppBot gets a
-- user's alerts. Run after 005_source_snapshots.sql.
-- Written by the server only (secret key); a user can read their own row.
create table public.telegram_links (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  -- Set once the user pressed Start in Telegram; one chat follows one account.
  chat_id          bigint unique,
  linked_at        timestamptz,
  -- SHA-256 of the one-time token in the "Connect Telegram" link.
  link_token_hash  text unique,
  link_expires_at  timestamptz,
  created_at       timestamptz not null default now()
);

alter table public.telegram_links enable row level security;

create policy "own telegram link: read" on public.telegram_links for select using (user_id = auth.uid());
