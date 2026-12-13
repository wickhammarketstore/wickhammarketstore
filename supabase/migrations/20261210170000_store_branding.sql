-- Store branding & landing-page content (all store-specific look lives in the config row).
alter table public.stores
  add column accent_color     text not null default '#c9a24b' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  add column background_color text not null default '#faf6ec' check (background_color ~ '^#[0-9a-fA-F]{6}$'),
  add column icon_url         text,                       -- small mark for header, favicon and page watermark
  add column hero_image_url   text,                       -- landing page photo
  add column cover_image_url  text,                       -- signed-in home cover photo
  add column map_url          text,                       -- "Get directions" link
  add column about            text,                       -- short paragraph for the landing page
  add column gallery          jsonb not null default '[]'::jsonb
    check (jsonb_typeof(gallery) = 'array');              -- [{ "url": "...", "caption": "..." }]
