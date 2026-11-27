-- Link each watch to its Firecrawl Monitor (scheduled checks + webhook). Run after 002.
alter table public.watches add column firecrawl_monitor_id text;
create index watches_monitor_idx on public.watches (firecrawl_monitor_id);
