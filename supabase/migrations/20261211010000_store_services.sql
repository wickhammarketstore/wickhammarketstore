-- In-store services shown on the landing page: [{ "icon": "...", "title": "...", "text": "..." }]
alter table public.stores
  add column services jsonb not null default '[]'::jsonb check (jsonb_typeof(services) = 'array');
