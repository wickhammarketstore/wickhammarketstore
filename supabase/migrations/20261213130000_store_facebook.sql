-- Link to the shop's Facebook page (shown in the footer).
alter table public.stores add column if not exists facebook_url text;
