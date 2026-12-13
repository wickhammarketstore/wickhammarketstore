-- Sales dashboard: build periods from UK calendar days (local midnight to local midnight),
-- so ranges that cross a clock change still start at midnight and keep every day.
create or replace function public.staff_sales_dashboard(p_period text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tz constant text := 'Europe/London';
  local_today date := (now() at time zone tz)::date;
  d_from date;
  d_to date;            -- exclusive
  v_from timestamptz;
  v_to timestamptz;
  v_prev_from timestamptz;
  v_hourly boolean;
  result jsonb;
begin
  if not public.is_staff() then
    raise exception 'Staff only' using errcode = '42501';
  end if;

  case p_period
    when 'today' then d_from := local_today; d_to := local_today + 1;
    when 'yesterday' then d_from := local_today - 1; d_to := local_today;
    when '7d' then d_from := local_today - 6; d_to := local_today + 1;
    when '30d' then d_from := local_today - 29; d_to := local_today + 1;
    when '60d' then d_from := local_today - 59; d_to := local_today + 1;
    when '90d' then d_from := local_today - 89; d_to := local_today + 1;
    else raise exception 'Unknown period %', p_period using errcode = '22023';
  end case;
  v_from := d_from::timestamp at time zone tz;
  v_to := d_to::timestamp at time zone tz;
  v_prev_from := (d_from - (d_to - d_from))::timestamp at time zone tz;
  v_hourly := p_period in ('today', 'yesterday');

  with
  cur as (select * from public.orders where created_at >= v_from and created_at < v_to),
  prev as (select * from public.orders where created_at >= v_prev_from and created_at < v_from),
  buckets as (
    select b from generate_series(
      d_from::timestamp,
      d_to::timestamp - case when v_hourly then interval '1 hour' else interval '1 day' end,
      case when v_hourly then interval '1 hour' else interval '1 day' end) as b
  ),
  series as (
    select b, coalesce(sum(o.total), 0) as sales, count(o.id) as orders
    from buckets
    left join cur o on date_trunc(case when v_hourly then 'hour' else 'day' end, o.created_at at time zone tz) = b
    group by b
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
