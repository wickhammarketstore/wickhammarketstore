-- "Why shop local" page content, per store: [{ "title": "...", "text": "...", "image": url }]
alter table public.stores
  add column why_shop jsonb not null default '[]'::jsonb check (jsonb_typeof(why_shop) = 'array');
