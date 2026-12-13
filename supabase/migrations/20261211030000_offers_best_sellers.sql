-- Offers (discounts) and best sellers, both maintained by staff in the admin portal.
--
-- Offers: a percentage off a category or a hand-picked list of products, optionally
-- time-boxed. The discounted price is computed in the database (sale_price) and
-- place_order charges it, so the customer can never set their own price.
-- Tobacco and nicotine products are never discounted (UK promotion rules).
--
-- Best sellers: staff can pin products; the rest of the list is filled from what has
-- actually sold in the last 60 days.

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------
create table public.offers (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null default public.current_store_id() references public.stores (id),
  title        text not null check (length(trim(title)) between 1 and 80),
  subtitle     text check (subtitle is null or length(subtitle) <= 160),
  -- short label for the banner, e.g. "20% OFF" (defaults to the percentage in the app)
  badge        text check (badge is null or length(badge) <= 24),
  percent_off  numeric(5, 2) check (percent_off is null or (percent_off > 0 and percent_off <= 90)),
  category     text,
  product_ids  uuid[] not null default '{}',
  colour       text check (colour is null or colour ~ '^#[0-9a-fA-F]{6}$'),
  starts_at    timestamptz not null default now(),
  ends_at      timestamptz check (ends_at is null or ends_at > starts_at),
  active       boolean not null default true,
  sort         int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index offers_live_idx on public.offers (active, starts_at, ends_at);

create trigger offers_touch_updated_at
  before update on public.offers
  for each row execute function public.touch_updated_at();

alter table public.offers enable row level security;

revoke all on table public.offers from anon, authenticated;
grant all on table public.offers to service_role;
grant select on public.offers to anon, authenticated;
grant insert, update, delete on public.offers to authenticated;   -- RLS: staff only

create policy "Live offers are public"
  on public.offers for select to anon, authenticated
  using (active and starts_at <= now() and (ends_at is null or ends_at > now()) or (select public.is_staff()));
create policy "Staff add offers"
  on public.offers for insert to authenticated with check ((select public.is_staff()));
create policy "Staff edit offers"
  on public.offers for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "Staff delete offers"
  on public.offers for delete to authenticated using ((select public.is_staff()));

alter publication supabase_realtime add table public.offers;

-- ---------------------------------------------------------------------------
-- sale_price(product): the price after the best live offer. PostgREST exposes it
-- as a computed column: select=*,sale_price
-- ---------------------------------------------------------------------------
create or replace function public.sale_price(p public.products)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce(p.category, '') ~* '(tobacco|cigar|vape|nicotine)' then p.price
    else coalesce((
      select round(p.price * (100 - max(o.percent_off)) / 100, 2)
      from public.offers o
      where o.active
        and o.percent_off is not null
        and o.store_id = p.store_id
        and o.starts_at <= now()
        and (o.ends_at is null or o.ends_at > now())
        and (p.id = any (o.product_ids) or (cardinality(o.product_ids) = 0 and o.category = p.category))
      having max(o.percent_off) is not null
    ), p.price)
  end
$$;

revoke all on function public.sale_price(public.products) from public;
grant execute on function public.sale_price(public.products) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Best sellers
-- ---------------------------------------------------------------------------
alter table public.products add column best_seller boolean not null default false;

-- Pinned products first, then the most-sold in the last 60 days. Only in-stock items.
-- Exposes a ranking only (no order or customer data). Tobacco/nicotine never listed.
create or replace function public.best_sellers(p_limit int default 12)
returns table (product_id uuid, pinned boolean, sold bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.best_seller, coalesce(s.sold, 0)
  from public.products p
  left join (
    select oi.product_id, sum(oi.quantity) as sold
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.created_at > now() - interval '60 days'
    group by oi.product_id
  ) s on s.product_id = p.id
  where p.in_stock
    and coalesce(p.category, '') !~* '(tobacco|cigar|vape|nicotine)'
    and (p.best_seller or coalesce(s.sold, 0) > 0)
  order by p.best_seller desc, coalesce(s.sold, 0) desc, p.name
  limit least(greatest(coalesce(p_limit, 12), 1), 30)
$$;

revoke all on function public.best_sellers(int) from public;
grant execute on function public.best_sellers(int) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Orders charge the sale price; the full price is kept for the receipt.
-- ---------------------------------------------------------------------------
alter table public.order_items add column was_price numeric(10, 2);

create or replace function public.place_order(p_items jsonb, p_notes text default null)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_order public.orders;
  v_item  record;
begin
  if v_uid is null then
    raise exception 'You need to be signed in to place an order' using errcode = '28000';
  end if;
  if public.is_staff() then
    raise exception 'Staff accounts cannot place customer orders' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your basket is empty' using errcode = 'P0001';
  end if;

  insert into public.orders (customer_id, customer_name, notes)
  values (
    v_uid,
    (select full_name from public.profiles where id = v_uid),
    nullif(left(trim(coalesce(p_notes, '')), 500), '')
  )
  returning * into v_order;

  for v_item in
    select (e ->> 'product_id')::uuid as product_id,
           sum((e ->> 'quantity')::int)  as quantity
    from jsonb_array_elements(p_items) as e
    group by 1
  loop
    if v_item.quantity is null or v_item.quantity < 1 or v_item.quantity > 99 then
      raise exception 'Invalid quantity' using errcode = 'P0001';
    end if;

    insert into public.order_items (order_id, product_id, product_name, quantity, price_at_order, age_restricted, was_price)
    select v_order.id, p.id, p.name, v_item.quantity, sp.price, p.age_restricted,
           case when sp.price < p.price then p.price end
    from public.products p
    cross join lateral (select public.sale_price(p) as price) sp
    where p.id = v_item.product_id and p.in_stock;

    if not found then
      raise exception 'An item in your basket is no longer available'
        using errcode = 'P0001', detail = v_item.product_id::text;
    end if;
  end loop;

  update public.orders
     set total = (select coalesce(sum(quantity * price_at_order), 0)
                  from public.order_items where order_id = v_order.id)
   where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.place_order(jsonb, text) from public, anon;
grant execute on function public.place_order(jsonb, text) to authenticated;
