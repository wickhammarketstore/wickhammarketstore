-- Home page category cards: a short label and a one-line note per category,
-- e.g. {"Fruit & Veg": {"label": "Fruit & Veg", "note": "Seasonal & local"}}.
-- Also an optional photo for the home page's "Why shop local?" card.
alter table public.stores add column if not exists category_cards jsonb not null default '{}'::jsonb;
alter table public.stores add column if not exists why_image text;
