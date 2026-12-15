-- Guest limits. Run after 006_telegram_links.sql.
--
-- 1. Watches are only added or changed by the server, which applies the page
--    limits (guests: official sources and the demo blog only). With these
--    policies, any signed-in user, guests included, could insert any URL or
--    rewrite a watch's URL straight through the Supabase API.
drop policy "own watches: insert" on public.watches;
drop policy "own watches: update" on public.watches;

-- 2. Daily cap on the dashboard actions that spend scraping, AI and on-chain
-- credits ("Check now", "Run monitor now", demo announcements).
-- Server only: no policy, so no user can
-- read or write it, and only the secret key may call the function.
create table public.manual_actions (
  user_id  uuid not null references auth.users (id) on delete cascade,
  day      date not null,
  count    integer not null default 0,
  primary key (user_id, day)
);

alter table public.manual_actions enable row level security;

-- Counts one action for today (UTC) and returns true, or returns null once
-- the user already took p_limit actions today. Atomic: two clicks at the
-- same instant cannot both pass the last slot.
create function public.take_manual_action(p_user uuid, p_limit integer)
returns boolean
language sql
security definer
set search_path = public
as $$
  insert into public.manual_actions as m (user_id, day, count)
  values (p_user, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set count = m.count + 1
  where m.count < p_limit
  returning true;
$$;

revoke execute on function public.take_manual_action(uuid, integer) from public, anon, authenticated;
