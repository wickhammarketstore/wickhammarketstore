-- Staff-only reporting: the customer list and the sales dashboard.
-- Both are SECURITY DEFINER (they read auth.users for emails and aggregate all orders),
-- so each checks is_staff() first and refuses everyone else.

-- ---------------------------------------------------------------------------
-- Customers: who has an account, how they sign in, and what they've ordered.
-- ---------------------------------------------------------------------------
create or replace function public.staff_customers()
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  sign_in text,             -- 'google', 'email' or 'google + email'
  joined_at timestamptz,
  last_sign_in_at timestamptz,
  order_count bigint,
  total_spent numeric,
  last_order_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'Staff only' using errcode = '42501';
  end if;
  return query
  select
    p.id,
    p.full_name,
    u.email::text,
    p.phone,
    coalesce(
      (select string_agg(x, ' + ' order by x)
         from jsonb_array_elements_text(coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb)) as x),
      'email'),
    p.created_at,
    u.last_sign_in_at,
    count(o.id),
    coalesce(sum(o.total), 0)::numeric,
    max(o.created_at)
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.orders o on o.customer_id = p.id
  where p.role = 'customer'
  group by p.id, u.id
  order by p.created_at desc;
end;
$$;

revoke all on function public.staff_customers() from public, anon;
grant execute on function public.staff_customers() to authenticated;

-- ---------------------------------------------------------------------------
-- Sales dashboard for one period, in UK time:
--   'today' | 'yesterday' | '7d' | '30d' | '60d' | '90d'
-- Returns totals for the period and for the period just before it (for the
-- change %), a zero-filled series (hourly for a single day, daily otherwise),
-- and the top products by sales value.
-- ---------------------------------------------------------------------------
create or replace function public.staff_sales_dashboard(p_period text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tz constant text := 'Europe/London';
  today_start timestamptz := (date_trunc('day', now() at time zone tz)) at time zone tz;
  v_from timestamptz;
  v_to timestamptz;
  v_prev_from timestamptz;
  v_step interval;
  v_hourly boolean;
  result jsonb;
begin
  if not public.is_staff() then
    raise exception 'Staff only' using errcode = '42501';
  end if;

  case p_period
    when 'today' then v_from := today_start; v_to := today_start + interval '1 day';
    when 'yesterday' then v_from := today_start - interval '1 day'; v_to := today_start;
    when '7d' then v_from := today_start - interval '6 days'; v_to := today_start + interval '1 day';
    when '30d' then v_from := today_start - interval '29 days'; v_to := today_start + interval '1 day';
    when '60d' then v_from := today_start - interval '59 days'; v_to := today_start + interval '1 day';
    when '90d' then v_from := today_start - interval '89 days'; v_to := today_start + interval '1 day';
    else raise exception 'Unknown period %', p_period using errcode = '22023';
  end case;
  v_prev_from := v_from - (v_to - v_from);
  v_hourly := p_period in ('today', 'yesterday');
  v_step := case when v_hourly then interval '1 hour' else interval '1 day' end;

  with
  cur as (select * from public.orders where created_at >= v_from and created_at < v_to),
  prev as (select * from public.orders where created_at >= v_prev_from and created_at < v_from),
  buckets as (
    select b from generate_series(v_from at time zone tz, (v_to at time zone tz) - v_step, v_step) as b
  ),
  series as (
    select b,
      coalesce(sum(o.total), 0) as sales,
      count(o.id) as orders
    from buckets
    left join cur o on date_trunc(case when v_hourly then 'hour' else 'day' end, o.created_at at time zone tz) = b
    group by b
    order by b
  ),
  top as (
    select i.product_name as name, sum(i.quantity) as qty, sum(i.quantity * i.price_at_order) as sales
    from public.order_items i join cur o on o.id = i.order_id
    group by i.product_name
    order by sales desc, qty desc
    limit 10
  )
  select jsonb_build_object(
    'period', p_period,
    'from', v_from,
    'to', v_to,
    'hourly', v_hourly,
    'totals', (select jsonb_build_object(
        'orders', count(*),
        'sales', coalesce(sum(total), 0),
        'collected', coalesce(sum(total) filter (where status = 'collected'), 0),
        'waiting', coalesce(sum(total) filter (where status <> 'collected'), 0),
        'customers', count(distinct customer_id)) from cur),
    'previous', (select jsonb_build_object(
        'orders', count(*),
        'sales', coalesce(sum(total), 0),
        'customers', count(distinct customer_id)) from prev),
    'new_customers', (select count(*) from public.profiles p
        where p.role = 'customer' and p.created_at >= v_from and p.created_at < v_to),
    'series', coalesce((select jsonb_agg(jsonb_build_object('t', to_char(b, 'YYYY-MM-DD"T"HH24:MI'), 'sales', sales, 'orders', orders) order by b) from series), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'sales', sales) order by sales desc, qty desc) from top), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.staff_sales_dashboard(text) from public, anon;
grant execute on function public.staff_sales_dashboard(text) to authenticated;
