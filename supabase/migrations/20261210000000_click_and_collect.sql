-- =============================================================================
-- Click & Collect — core schema
-- Generic for every store: one Supabase project per store, one row in `stores`.
-- Re-runnable on a fresh project; contains no store-specific data (see seed.sql).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('customer', 'staff');
create type public.order_status as enum ('placed', 'packed', 'collected');

-- ---------------------------------------------------------------------------
-- Store configuration (exactly one row per project)
-- ---------------------------------------------------------------------------
create table public.stores (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  tagline       text,
  address       text,
  phone         text,
  email         text,
  opening_hours text,
  categories    text[] not null default '{}',
  logo_url      text,
  theme_color   text not null default '#1f6f4a' check (theme_color ~ '^#[0-9a-fA-F]{6}$'),
  currency      text not null default 'GBP' check (currency ~ '^[A-Z]{3}$'),
  locale        text not null default 'en-GB',
  created_at    timestamptz not null default now()
);

-- Only one store row may exist in a project.
create unique index stores_singleton on public.stores ((true));

create or replace function public.current_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.stores limit 1
$$;

-- ---------------------------------------------------------------------------
-- Profiles: one per auth user, carries the role. Role is never client-settable.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       public.app_role not null default 'customer',
  full_name  text,
  phone      text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Every self-service signup is a customer. Staff are promoted by an operator
  -- (scripts/create-staff.mjs or SQL), never via signup metadata.
  insert into public.profiles (id, role, full_name)
  values (new.id, 'customer', nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'staff'
  )
$$;

-- ---------------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------------
create table public.products (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null default public.current_store_id() references public.stores (id),
  name        text not null check (length(trim(name)) > 0),
  description text,
  price       numeric(10, 2) not null check (price >= 0),
  category    text,
  image_url   text,
  in_stock    boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index products_catalog_idx on public.products (in_stock, category, name);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger products_touch_updated_at
  before update on public.products
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create table public.orders (
  id            uuid primary key default gen_random_uuid(),
  order_number  bigint generated always as identity unique,
  store_id      uuid not null default public.current_store_id() references public.stores (id),
  customer_id   uuid not null references public.profiles (id) on delete cascade,
  customer_name text,            -- snapshot at checkout, shown to staff at pickup
  notes         text,
  status        public.order_status not null default 'placed',
  total         numeric(10, 2) not null default 0,
  created_at    timestamptz not null default now(),
  packed_at     timestamptz,
  collected_at  timestamptz
);

create index orders_created_idx on public.orders (created_at desc);
create index orders_customer_idx on public.orders (customer_id, created_at desc);

create table public.order_items (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders (id) on delete cascade,
  product_id     uuid references public.products (id) on delete set null,
  product_name   text not null,  -- snapshot so history survives product edits
  quantity       integer not null check (quantity between 1 and 99),
  price_at_order numeric(10, 2) not null check (price_at_order >= 0)
);

create index order_items_order_idx on public.order_items (order_id);

-- Status may only move forward: placed -> packed -> collected. Timestamps are server-set.
create or replace function public.orders_status_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if not ((old.status = 'placed' and new.status = 'packed')
         or (old.status = 'packed' and new.status = 'collected')) then
      raise exception 'Order cannot move from % to %', old.status, new.status
        using errcode = 'P0001';
    end if;
    if new.status = 'packed' then new.packed_at := now(); end if;
    if new.status = 'collected' then new.collected_at := now(); end if;
  end if;
  return new;
end;
$$;

create trigger orders_status_guard
  before update on public.orders
  for each row execute function public.orders_status_guard();

-- ---------------------------------------------------------------------------
-- place_order: the only way to create an order. Prices and stock are checked
-- server-side; the client only sends product ids and quantities.
-- p_items: [{"product_id": "<uuid>", "quantity": 2}, ...]
-- ---------------------------------------------------------------------------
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

    insert into public.order_items (order_id, product_id, product_name, quantity, price_at_order)
    select v_order.id, p.id, p.name, v_item.quantity, p.price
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

-- ---------------------------------------------------------------------------
-- Privileges (explicit, so behaviour does not depend on project defaults)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on table public.stores, public.profiles, public.products,
                   public.orders, public.order_items
  to service_role;

revoke all on table public.stores, public.profiles, public.products,
                    public.orders, public.order_items
  from anon, authenticated;

grant select on public.stores   to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;       -- RLS: staff only
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;    -- never role
grant select on public.orders to authenticated;
grant update (status) on public.orders to authenticated;                -- RLS: staff only
grant select on public.order_items to authenticated;

revoke all on function public.place_order(jsonb, text) from public, anon;
grant execute on function public.place_order(jsonb, text) to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.current_store_id() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.stores      enable row level security;
alter table public.profiles    enable row level security;
alter table public.products    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

create policy "Store config is public"
  on public.stores for select to anon, authenticated using (true);

create policy "Users read their own profile"
  on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- All products are readable (the catalog query filters in_stock = true). Keeping
-- out-of-stock rows readable lets realtime tell open catalogs to hide them instantly.
create policy "Products are public"
  on public.products for select to anon, authenticated using (true);
create policy "Staff add products"
  on public.products for insert to authenticated with check ((select public.is_staff()));
create policy "Staff edit products"
  on public.products for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy "Staff delete products"
  on public.products for delete to authenticated using ((select public.is_staff()));

create policy "Customers read own orders, staff read all"
  on public.orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_staff()));
create policy "Staff update order status"
  on public.orders for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "Order items follow their order"
  on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id
      and (o.customer_id = (select auth.uid()) or (select public.is_staff()))
  ));

-- ---------------------------------------------------------------------------
-- Realtime: staff dashboard (orders), customer order status (orders),
-- live catalog stock changes (products). RLS applies to every subscriber.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.orders, public.products;

-- ---------------------------------------------------------------------------
-- Product image storage: public read, staff write.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
on conflict (id) do nothing;

create policy "Staff upload product images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (select public.is_staff()));
create policy "Staff update product images"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and (select public.is_staff()));
create policy "Staff delete product images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (select public.is_staff()));
