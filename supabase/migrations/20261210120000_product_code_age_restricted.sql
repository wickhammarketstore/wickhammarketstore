-- =============================================================================
-- Product code (supplier SKU) for bulk import/updates, and age-restricted flag
-- (alcohol, tobacco, vapes) so customers and staff know ID is needed at collection.
-- =============================================================================

alter table public.products
  add column sku text,
  add column age_restricted boolean not null default false;

create unique index products_sku_key on public.products (sku) where sku is not null;

-- Snapshot on each order line, so the packing screen shows it even if the product changes later.
alter table public.order_items
  add column age_restricted boolean not null default false;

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

    insert into public.order_items (order_id, product_id, product_name, quantity, price_at_order, age_restricted)
    select v_order.id, p.id, p.name, v_item.quantity, p.price, p.age_restricted
    from public.products p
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
