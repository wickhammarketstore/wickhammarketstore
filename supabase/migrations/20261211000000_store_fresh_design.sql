-- "Fresh" design: animated hero slides, trust strip, promo banners, featured categories.
alter table public.stores drop constraint stores_design_check;
alter table public.stores add constraint stores_design_check check (design in ('heritage', 'boutique', 'market', 'fresh'));
alter table public.stores
  add column hero_slides jsonb not null default '[]'::jsonb check (jsonb_typeof(hero_slides) = 'array'),
    -- [{ "word": "BASKET", "title": "...", "text": "...", "bg": "#hex", "items": ["bread","milk"], "category": "..." }]
  add column highlights jsonb not null default '[]'::jsonb check (jsonb_typeof(highlights) = 'array'),
    -- [{ "icon": "bag", "title": "...", "text": "..." }]
  add column promos jsonb not null default '[]'::jsonb check (jsonb_typeof(promos) = 'array'),
    -- [{ "title": "...", "text": "...", "bg": "#hex", "items": ["..."], "category": "..." , "href": "..." }]
  add column featured_categories text[] not null default '{}';
