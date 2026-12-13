-- Bulk import upserts on sku, which needs a real unique constraint (not a partial index).
-- NULLs stay allowed for products added by hand without a code (NULLs are never equal).
drop index if exists public.products_sku_key;
alter table public.products add constraint products_sku_key unique (sku);
