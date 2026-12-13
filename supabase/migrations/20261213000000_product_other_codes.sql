-- Other supplier codes for the same product (Booker re-codes packs; branches use different codes).
-- The staff invoice import matches these as well as sku, so a re-coded line updates the existing product.
alter table public.products add column other_codes text[] not null default '{}';
create index products_other_codes_idx on public.products using gin (other_codes);
