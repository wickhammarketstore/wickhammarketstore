-- Which site design the store uses: heritage | boutique | market (see globals.css [data-design]).
alter table public.stores
  add column design text not null default 'heritage' check (design in ('heritage', 'boutique', 'market'));
