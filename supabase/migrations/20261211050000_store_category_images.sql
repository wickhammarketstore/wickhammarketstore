-- Optional photo per category for the home page "Shop by category" tiles/panels.
-- { "<category name>": "<image url>" }; categories without one keep their drawn icon.
alter table public.stores
  add column category_images jsonb not null default '{}'::jsonb
  check (jsonb_typeof(category_images) = 'object');
