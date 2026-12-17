-- Shared daily budgets. Run after 007_guest_limits.sql.
--
-- Guests are free to create, so a per-account cap does not bound what they
-- spend: these counters cap an action for ALL guests together, per day (UTC).
-- Used for ElevenLabs credits: voice analyst sessions and new alert voices.
-- Server only: no policy, so no user can read or write it, and only the
-- secret key may call the function.
create table public.daily_budgets (
  key    text not null,
  day    date not null,
  count  integer not null default 0,
  primary key (key, day)
);

alter table public.daily_budgets enable row level security;

-- Counts one use of p_key for today (UTC) and returns true, or returns null
-- once p_limit uses were counted today. Atomic, like take_manual_action.
create function public.take_daily_budget(p_key text, p_limit integer)
returns boolean
language sql
security definer
set search_path = public
as $$
  insert into public.daily_budgets as b (key, day, count)
  values (p_key, (now() at time zone 'utc')::date, 1)
  on conflict (key, day) do update set count = b.count + 1
  where b.count < p_limit
  returning true;
$$;

revoke execute on function public.take_daily_budget(text, integer) from public, anon, authenticated;
