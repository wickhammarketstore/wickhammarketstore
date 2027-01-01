"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase, errorMessage } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Order } from "@/lib/types";
import { RequireCustomer, Spinner } from "@/components/Guards";
import { StatusBadge, StatusTrail } from "@/components/StatusTrail";
import { ReceiptButton } from "@/components/ReceiptDialog";

function OrderHistory() {
  usePageTitle("My orders");
  const { user } = useAuth();
  const { store } = useStore();
  const params = useSearchParams();
  const placed = params.get("placed");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("customer_id", userId)
      .order("created_at", { ascending: false });
    if (error) setError(errorMessage(error));
    else {
      setError(null);
      setOrders(data as Order[]);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    load();
    // Status changes made by staff arrive here live — no refresh needed.
    const channel = supabase
      .channel(`orders-customer-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `customer_id=eq.${userId}` },
        () => load(),
      )
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, load]);

  return (
    <div>
      <div className="row spread" style={{ marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>My orders</h1>
        <span className={`live ${live ? "on" : ""}`}>{live ? "Live updates on" : "Connecting…"}</span>
      </div>
      {placed ? (
        <div className="notice ok" style={{ marginBottom: "1rem" }}>
          Thanks! Order #{placed} has been placed. We&apos;ll mark it ready here as soon as it&apos;s packed.
        </div>
      ) : null}
      {error ? <div className="notice error">{error}</div> : null}
      {orders === null && !error ? <Spinner /> : null}
      {orders && orders.length === 0 ? (
        <div className="empty">
          <p className="muted">You haven&apos;t placed any orders yet.</p>
          <Link href="/shop" className="btn">Start shopping</Link>
        </div>
      ) : null}
      {orders?.map((o) => (
        <section key={o.id} className="card order-card" data-order-number={o.order_number} data-status={o.status}>
          <div className="order-head">
            <div>
              <h2 style={{ margin: 0 }}>Order #{o.order_number}</h2>
              <div className="muted small">Placed {formatDateTime(store, o.created_at)}</div>
            </div>
            <StatusBadge status={o.status} />
          </div>
          <StatusTrail status={o.status} />
          {o.status !== "collected" && o.order_items?.some((i) => i.age_restricted) ? (
            <div className="notice info" style={{ marginBottom: "0.5rem" }}>Includes 18+ items: bring photo ID when you collect.</div>
          ) : null}
          {o.status === "packed" ? (
            <div className="notice ok">Your order is packed and ready to collect. Pay when you pick it up.</div>
          ) : null}
          <ul className="item-list">
            {o.order_items?.map((i) => (
              <li key={i.id}>
                <span>
                  {i.quantity} × {i.product_name}
                </span>
                <span>{formatMoney(store, i.quantity * Number(i.price_at_order))}</span>
              </li>
            ))}
            {Number(o.service_charge) > 0 ? (
              <li className="muted">
                <span>Service charge</span>
                <span>{formatMoney(store, Number(o.service_charge))}</span>
              </li>
            ) : null}
          </ul>
          <div className="totals" style={{ paddingRight: 0 }}>
            <span>{o.status === "collected" ? "Total paid in store" : "Total to pay in store"}</span>
            <span>{formatMoney(store, o.total)}</span>
          </div>
          {store && o.status !== "placed" ? (
            <div className="row" style={{ justifyContent: "flex-end", marginTop: "0.75rem" }}>
              <ReceiptButton store={store} order={o} label="Receipt · print or download" />
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <RequireCustomer>
      <Suspense>
        <OrderHistory />
      </Suspense>
    </RequireCustomer>
  );
}
