-- 1. Service charge: a fixed amount the store adds to every order (0 = none).
--    The order keeps its own copy, so changing the store's charge later never changes old orders.
-- 2. VAT number, printed on the bills staff download for customers.
-- 3. Staff can edit the shop's photo gallery (only that column of the store row).

alter table public.stores add column if not exists service_charge numeric(10, 2) not null default 0
  check (service_charge >= 0 and service_charge <= 50);
alter table public.stores add column if not exists vat_number text;

alter table public.orders add column if not exists service_charge numeric(10, 2) not null default 0
  check (service_charge >= 0);

-- place_order: unchanged except that the store's service charge is recorded on the order and added to the total.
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
  v_charge numeric(10, 2);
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

  select coalesce(s.service_charge, 0) into v_charge
    from public.stores s where s.id = public.current_store_id();

  insert into public.orders (customer_id, customer_name, notes, service_charge)
  values (
    v_uid,
    (select full_name from public.profiles where id = v_uid),
    nullif(left(trim(coalesce(p_notes, '')), 500), ''),
    coalesce(v_charge, 0)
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
                  from public.order_items where order_id = v_order.id) + v_order.service_charge
   where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;
revoke all on function public.place_order(jsonb, text) from public, anon;
grant execute on function public.place_order(jsonb, text) to authenticated;

-- Gallery: staff may change the gallery column, nothing else on the store row.
grant update (gallery) on public.stores to authenticated;
drop policy if exists "Staff edit gallery" on public.stores;
create policy "Staff edit gallery"
  on public.stores for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());
