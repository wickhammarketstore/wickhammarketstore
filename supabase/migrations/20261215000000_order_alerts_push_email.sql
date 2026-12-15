-- New-order alerts that work when no staff page is open: push notifications to staff devices
-- and an email to the shop. When an order is committed, a trigger posts the order (with its items,
-- the shop's alert email and the staff push subscriptions) to the Edge Function "order-alert".
--
-- The function URL and a shared secret live in Supabase Vault (not in this file):
--   select vault.create_secret('<url>/functions/v1/order-alert', 'order_alert_url');
--   select vault.create_secret('<random>', 'order_alert_secret');
-- Without them the trigger does nothing, so placing an order never depends on alerts.

create extension if not exists pg_net with schema extensions;

-- Where order emails go: one or more addresses, separated by commas. Staff only (the stores
-- table is public, so the address is kept out of it).
create table if not exists public.order_alert_settings (
  store_id   uuid primary key default public.current_store_id() references public.stores (id),
  emails     text check (emails is null or length(emails) <= 500),
  updated_at timestamptz not null default now()
);
alter table public.order_alert_settings enable row level security;
drop policy if exists "Staff manage order alert settings" on public.order_alert_settings;
create policy "Staff manage order alert settings" on public.order_alert_settings
  for all to authenticated using (public.is_staff()) with check (public.is_staff());
revoke all on public.order_alert_settings from anon, authenticated;
grant select, insert, update on public.order_alert_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Staff push subscriptions (one row per device/browser)
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null default public.current_store_id() references public.stores (id),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  device     text,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

-- Staff can see their own devices. Writes go through the functions below.
drop policy if exists "Staff see own push subscriptions" on public.push_subscriptions;
create policy "Staff see own push subscriptions" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid() and public.is_staff());
revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to authenticated;

-- Save this device for the signed-in staff member. A shared shop tablet may have been saved by
-- someone else before: the device then moves to whoever saved it last.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_device text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'Only staff can get order alerts.' using errcode = '42501';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'Invalid push subscription.' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, device)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_device, 200))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        device = excluded.device, store_id = public.current_store_id(), created_at = now();
end;
$$;

create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'Only staff can change order alerts.' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
end;
$$;

-- Called by the Edge Function to drop devices the push service says are gone (404/410).
create or replace function public.prune_push_subscriptions(p_secret text, p_endpoints text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'order_alert_secret';
  if v_secret is null or p_secret is distinct from v_secret then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
end;
$$;

-- ---------------------------------------------------------------------------
-- Sending
-- ---------------------------------------------------------------------------
create or replace function public.post_order_alert(p_body jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'order_alert_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'order_alert_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-alert-secret', v_secret),
    timeout_milliseconds := 10000
  );
end;
$$;

-- Runs when the order's transaction commits (deferred), so its items are there too.
create or replace function public.alert_new_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public.post_order_alert(jsonb_build_object(
      'kind', 'order',
      'order', (select jsonb_build_object(
          'id', o.id, 'order_number', o.order_number, 'customer_name', o.customer_name,
          'customer_phone', p.phone, 'notes', o.notes, 'total', o.total,
          'service_charge', o.service_charge, 'created_at', o.created_at)
        from public.orders o left join public.profiles p on p.id = o.customer_id
        where o.id = new.id),
      'items', coalesce((select jsonb_agg(jsonb_build_object(
          'product_name', i.product_name, 'quantity', i.quantity,
          'price_at_order', i.price_at_order, 'age_restricted', i.age_restricted) order by i.product_name)
        from public.order_items i where i.order_id = new.id), '[]'::jsonb),
      'store', (select jsonb_build_object('name', s.name, 'alert_emails', a.emails,
          'currency', s.currency, 'locale', s.locale)
        from public.stores s left join public.order_alert_settings a on a.store_id = s.id
        where s.id = new.store_id),
      'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth))
        from public.push_subscriptions ps where ps.store_id = new.store_id), '[]'::jsonb)
    ));
  exception when others then
    -- An alert problem must never stop an order from being placed.
    raise warning 'order alert not sent: %', sqlerrm;
  end;
  return null;
end;
$$;

drop trigger if exists orders_alert_new on public.orders;
create constraint trigger orders_alert_new
  after insert on public.orders
  deferrable initially deferred
  for each row execute function public.alert_new_order();

-- "Send test": a test push to the signed-in staff member's own devices.
create or replace function public.send_test_push()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subs jsonb;
begin
  if not public.is_staff() then
    raise exception 'Only staff can send test alerts.' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]'::jsonb)
    into v_subs from public.push_subscriptions where user_id = auth.uid();
  perform public.post_order_alert(jsonb_build_object('kind', 'test', 'subscriptions', v_subs));
  return jsonb_array_length(v_subs);
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
revoke all on function public.remove_push_subscription(text) from public, anon;
revoke all on function public.send_test_push() from public, anon;
revoke all on function public.post_order_alert(jsonb) from public, anon, authenticated;
revoke all on function public.alert_new_order() from public, anon, authenticated;
revoke all on function public.prune_push_subscriptions(text, text[]) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;
grant execute on function public.send_test_push() to authenticated;
grant execute on function public.prune_push_subscriptions(text, text[]) to anon, authenticated;
