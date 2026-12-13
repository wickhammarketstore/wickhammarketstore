"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/types";
import { Spinner } from "@/components/Guards";
import { StatusBadge } from "@/components/StatusTrail";

type Filter = "active" | "collected" | "all";
const FILTERS: { key: Filter; label: string; statuses: OrderStatus[] }[] = [
  { key: "active", label: "To do", statuses: ["placed", "packed"] },
  { key: "collected", label: "Collected", statuses: ["collected"] },
  { key: "all", label: "All", statuses: ["placed", "packed", "collected"] },
];

export default function AdminDashboard() {
  usePageTitle("Orders");
  const { store } = useStore();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [filter, setFilter] = useState<Filter>("active");
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("orders")
      .select("*, order_items(quantity, age_restricted)")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      setError(errorMessage(error));
      return;
    }
    setError(null);
    const list = data as Order[];
    if (known.current) {
      const newIds = list.filter((o) => !known.current!.has(o.id)).map((o) => o.id);
      if (newIds.length) {
        setFresh((s) => new Set([...s, ...newIds]));
        setTimeout(() => setFresh((s) => new Set([...s].filter((id) => !newIds.includes(id)))), 2500);
      }
    }
    known.current = new Set(list.map((o) => o.id));
    setOrders(list);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel("orders-staff")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => load())
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const statuses = FILTERS.find((f) => f.key === filter)!.statuses;
  const shown = (orders ?? []).filter((o) => statuses.includes(o.status));
  const waiting = (orders ?? []).filter((o) => o.status === "placed").length;

  useEffect(() => {
    if (store) document.title = `${waiting ? `(${waiting}) ` : ""}Orders · ${store.name}`;
  }, [waiting, store]);

  return (
    <div>
      <div className="row spread" style={{ marginBottom: "0.75rem" }}>
        <h1 style={{ margin: 0 }}>Orders</h1>
        <span className={`live ${live ? "on" : ""}`}>{live ? "Live" : "Connecting…"}</span>
      </div>
      <div className="tabs" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={filter === f.key}
            className={`tab ${filter === f.key ? "active" : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
            {f.key === "active" && waiting ? ` (${waiting} new)` : ""}
          </button>
        ))}
      </div>
      {error ? <div className="notice error">{error}</div> : null}
      {orders === null && !error ? <Spinner /> : null}
      {orders && shown.length === 0 ? <div className="empty muted">No orders here.</div> : null}
      <div data-testid="admin-orders">
        {shown.map((o) => {
          const items = (o.order_items ?? []).reduce((n, i) => n + i.quantity, 0);
          return (
            // Plain <a>: the order page is a static shell that reads its id from the URL.
            <a
              key={o.id}
              href={`/admin/orders/${o.id}`}
              className={`card order-row ${fresh.has(o.id) ? "fresh" : ""}`}
              data-order-number={o.order_number}
            >
              <span className="order-num">#{o.order_number}</span>
              <span>
                <strong>{o.customer_name || "Customer"}</strong>
                {(o.order_items ?? []).some((i) => i.age_restricted) ? <> <span className="age-badge">18+</span></> : null}
                <span className="muted small"> · {items} item{items === 1 ? "" : "s"} · {formatDateTime(store, o.created_at)}</span>
              </span>
              <span className="price">{formatMoney(store, o.total)}</span>
              <StatusBadge status={o.status} />
            </a>
          );
        })}
      </div>
    </div>
  );
}
