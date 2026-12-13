"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Order } from "@/lib/types";
import { type Customer, signInLabel, initials, avatarTone } from "@/lib/customers";
import { Spinner } from "@/components/Guards";
import { StatusBadge } from "@/components/StatusTrail";

/** Staff: one customer's account details, totals, favourite products and every order with its items. */
function CustomerView() {
  const { store } = useStore();
  const id = useSearchParams().get("id") ?? "";
  const [customer, setCustomer] = useState<Customer | null | undefined>(undefined);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  usePageTitle(customer?.full_name || "Customer");

  useEffect(() => {
    if (!id) { setCustomer(null); return; }
    supabase.rpc("staff_customers").then(({ data, error }) => {
      if (error) setError(errorMessage(error));
      else setCustomer(((data as Customer[]) ?? []).find((c) => c.id === id) ?? null);
    });
    const load = () => supabase.from("orders").select("*, order_items(*)").eq("customer_id", id)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(errorMessage(error));
        else setOrders((data as Order[]) ?? []);
      });
    load();
    // New orders and status changes show up without a refresh.
    const channel = supabase.channel(`customer-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `customer_id=eq.${id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id]);

  const stats = useMemo(() => {
    const list = orders ?? [];
    const spent = list.reduce((n, o) => n + Number(o.total), 0);
    const open = list.filter((o) => o.status !== "collected").length;
    const items = new Map<string, { qty: number; spent: number }>();
    for (const o of list) for (const it of o.order_items ?? []) {
      const t = items.get(it.product_name) ?? { qty: 0, spent: 0 };
      t.qty += it.quantity; t.spent += it.quantity * Number(it.price_at_order);
      items.set(it.product_name, t);
    }
    const favourites = [...items.entries()].sort((a, b) => b[1].qty - a[1].qty).slice(0, 5);
    return {
      spent, open, favourites,
      average: list.length ? spent / list.length : 0,
      itemCount: [...items.values()].reduce((n, t) => n + t.qty, 0),
      first: list.length ? list[list.length - 1].created_at : null,
    };
  }, [orders]);

  if (error) return <div className="notice error">{error}</div>;
  if (customer === undefined) return <Spinner />;
  if (customer === null) {
    return (
      <div>
        <Link href="/admin/customers" className="link-button">← All customers</Link>
        <div className="empty muted">This customer wasn&apos;t found. The account may have been deleted.</div>
      </div>
    );
  }
  const date = (iso: string | null) => (iso ? formatDateTime(store, iso) : "—");

  return (
    <div className="cust-detail">
      <Link href="/admin/customers" className="link-button">← All customers</Link>

      <section className="card cust-profile">
        <span className={`cust-avatar big tone-${avatarTone(customer.id)}`} aria-hidden="true">{initials(customer)}</span>
        <div className="cust-profile-main">
          <h1>{customer.full_name || "No name given"}</h1>
          <div className="cust-contact">
            <a href={`mailto:${customer.email}`}>{customer.email}</a>
            {customer.phone ? <a href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}>{customer.phone}</a> : <span className="muted">No phone number</span>}
          </div>
        </div>
        <dl className="cust-facts">
          <div><dt>Signs in with</dt><dd>{signInLabel(customer.sign_in)}</dd></div>
          <div><dt>Joined</dt><dd>{date(customer.joined_at)}</dd></div>
          <div><dt>Last signed in</dt><dd>{date(customer.last_sign_in_at)}</dd></div>
          <div><dt>Customer ID</dt><dd className="mono small">{customer.id.slice(0, 8)}</dd></div>
        </dl>
      </section>

      <div className="stat-grid cust-stat-grid">
        <div className="stat-tile"><span className="stat-label">Orders</span><strong className="stat-value">{orders?.length ?? "…"}</strong><span className="muted small">{stats.open ? `${stats.open} not collected yet` : "all collected"}</span></div>
        <div className="stat-tile"><span className="stat-label">Total spent</span><strong className="stat-value">{formatMoney(store, stats.spent)}</strong><span className="muted small">{stats.itemCount} item{stats.itemCount === 1 ? "" : "s"}</span></div>
        <div className="stat-tile"><span className="stat-label">Average order</span><strong className="stat-value">{formatMoney(store, stats.average)}</strong></div>
        <div className="stat-tile"><span className="stat-label">First order</span><strong className="stat-value small-value">{stats.first ? date(stats.first).split(",")[0] : "—"}</strong><span className="muted small">{customer.last_order_at ? `last ${date(customer.last_order_at).split(",")[0]}` : ""}</span></div>
      </div>

      {stats.favourites.length ? (
        <section className="card">
          <h2 className="cust-h2">Buys most often</h2>
          <ol className="cust-favs">
            {stats.favourites.map(([name, t]) => (
              <li key={name}><span>{name}</span><span className="muted">{t.qty} × · {formatMoney(store, t.spent)}</span></li>
            ))}
          </ol>
        </section>
      ) : null}

      <h2 className="cust-h2">Orders</h2>
      {orders === null ? <Spinner /> : null}
      {orders && !orders.length ? <div className="empty muted">No orders yet.</div> : null}
      <div className="cust-orders">
        {(orders ?? []).map((o) => (
          <article key={o.id} className="card cust-order">
            <header className="cust-order-head">
              <div>
                <Link href={`/admin/orders/${o.id}`}><strong>Order #{o.order_number}</strong></Link>
                <div className="muted small">Placed {date(o.created_at)}</div>
              </div>
              <StatusBadge status={o.status} />
            </header>
            <table className="cust-items">
              <tbody>
                {(o.order_items ?? []).map((it) => (
                  <tr key={it.id}>
                    <td>{it.quantity} ×</td>
                    <td>{it.product_name} {it.age_restricted ? <span className="age-badge">18+</span> : null}</td>
                    <td className="num">
                      {it.was_price ? <s className="was-price">{formatMoney(store, Number(it.was_price) * it.quantity)}</s> : null}{" "}
                      {formatMoney(store, Number(it.price_at_order) * it.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td colSpan={2}>Total</td><td className="num"><strong>{formatMoney(store, o.total)}</strong></td></tr>
              </tfoot>
            </table>
            {o.notes ? <p className="cust-note"><strong>Note:</strong> {o.notes}</p> : null}
            <p className="muted small cust-times">
              {o.packed_at ? `Packed ${date(o.packed_at)}` : "Not packed yet"}
              {o.collected_at ? ` · Collected ${date(o.collected_at)}` : ""}
              {o.customer_name && o.customer_name !== customer.full_name ? ` · Name on order: ${o.customer_name}` : ""}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}

export default function AdminCustomerPage() {
  return (
    <Suspense>
      <CustomerView />
    </Suspense>
  );
}
