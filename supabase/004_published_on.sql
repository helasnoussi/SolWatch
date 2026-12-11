-- Publication date of the item an alert is about, when the page shows one.
-- Run before deploying the code that writes it. Run after 003.
alter table public.alerts add column published_on date;
