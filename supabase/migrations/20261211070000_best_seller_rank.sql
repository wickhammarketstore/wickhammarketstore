-- Best sellers keep the owner's order: pinned products sort by best_seller_rank (lowest first),
-- then by recent sales. The list can hold up to 100 products.
alter table public.products add column best_seller_rank int;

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
  order by p.best_seller desc, p.best_seller_rank nulls last, coalesce(s.sold, 0) desc, p.name
  limit least(greatest(coalesce(p_limit, 12), 1), 100)
$$;

revoke all on function public.best_sellers(int) from public;
grant execute on function public.best_sellers(int) to anon, authenticated;
