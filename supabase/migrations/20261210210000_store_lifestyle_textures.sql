-- Landing-page lifestyle cards and decorative background textures, per store.
alter table public.stores
  add column lifestyle jsonb not null default '[]'::jsonb check (jsonb_typeof(lifestyle) = 'array'),
    -- [{ "image": url, "title": "...", "text": "...", "category": "Pet Care" }]
  add column textures jsonb not null default '{}'::jsonb check (jsonb_typeof(textures) = 'object');
    -- { "paper": url, "waves": url }
