-- Product detail page: extra photos and supplier product information.
-- images:  extra photo URLs (side/back of pack), shown after image_url.
-- details: supplier product data, e.g.
--   { "brand", "pack_size", "ingredients", "allergens", "may_contain",
--     "nutrition": [{ "name", "per_100", "per_serving" }], "serving_size",
--     "storage", "country_of_origin", "dietary": [..], "source" }
-- Never hand-written: filled from the supplier's product data by the import/watch script.
alter table public.products
  add column images text[] not null default '{}',
  add column details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object');
