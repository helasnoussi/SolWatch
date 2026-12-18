-- Translations of alerts about official sources. Run after 008_daily_budgets.sql.
--
-- The pipeline writes an alert in each language its watchers read. Official
-- sources are mostly watched in English, so new accounts in another language
-- would see English: each English change is translated once per language and
-- shown in its place. Not proven on-chain (the registry counts changes, not
-- translations): the card says so and links the proof of the original.
-- Server only: no policy, read and written with the secret key.
create table public.alert_translations (
  content_hash text not null,
  language     text not null,
  title        text not null,
  summary      text not null,
  created_at   timestamptz not null default now(),
  primary key (content_hash, language)
);

alter table public.alert_translations enable row level security;
