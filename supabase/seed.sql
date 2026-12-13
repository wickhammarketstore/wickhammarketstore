-- =============================================================================
-- Store configuration row — the ONLY store-specific data in the system.
-- For a new store client: copy this file, change the values, run it once
-- against that store's own Supabase project after the migration.
-- =============================================================================
insert into public.stores (name, tagline, address, phone, email, opening_hours,
                           categories, logo_url, theme_color, currency, locale)
values (
  'Wickham Market Store & Post Office',
  'Order online, collect in store',
  '36 High Street, Wickham Market, Woodbridge, Suffolk IP13 0QS',
  '01728 746201',
  null,   -- TODO: shop contact email
  null,   -- TODO: opening hours, e.g. 'Mon–Sat 7am–7pm · Sun 8am–1pm'
  array['Fruit & Veg', 'Fresh & Chilled', 'Bakery', 'Frozen', 'Food Cupboard', 'Biscuits & Snacks',
        'Chocolate & Sweets', 'Soft Drinks', 'Beers, Wines & Cider', 'Spirits', 'Cigarettes', 'Rolling Tobacco',
        'Cigars', 'Vapes & Nicotine', 'Household', 'Health & Beauty', 'Pet Care', 'Post Office & Stationery'],
  null,   -- optional logo URL (e.g. uploaded to the product-images bucket)
  '#1f6f4a',
  'GBP',
  'en-GB'
)
on conflict do nothing;
