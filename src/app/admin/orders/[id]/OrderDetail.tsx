"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/types";
import { Spinner } from "@/components/Guards";
import { StatusBadge, StatusTrail } from "@/components/StatusTrail";
import { downloadBill } from "@/lib/bill";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function OrderDetail() {
  const { store } = useStore();
  const [id, setId] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  usePageTitle(order ? `Order #${order.order_number}` : "Order");

  useEffect(() => {
    const last = window.location.pathname.replace(/\/+$/, "").split("/").pop() ?? "";
    setId(UUID.test(last) ? last : "");
  }, []);

  const load = useCallback(async () => {
    if (!id) return;
    const { data, error } = await supabase.from("orders").select("*, order_items(*)").eq("id", id).maybeSingle();
    if (error) setError(errorMessage(error));
    setOrder((data as Order) ?? null);
  }, [id]);

  useEffect(() => {
    if (id === null) return;
    if (id === "") {
      setOrder(null);
      return;
    }
    load();
    const channel = supabase
      .channel(`order-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${id}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, load]);

  async function setStatus(status: OrderStatus) {
    if (!order) return;
    setBusy(true);
    setError(null);
    const { data, error } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", order.id)
      .select("*, order_items(*)")
      .single();
    setBusy(false);
    if (error) setError(errorMessage(error));
    else setOrder(data as Order);
  }

  if (order === undefined) return <Spinner />;
  if (order === null) {
    return (
      <div className="empty">
        <h1>Order not found</h1>
        <Link href="/admin" className="btn">Back to orders</Link>
      </div>
    );
  }

  return (
    <div className="stack" data-order-number={order.order_number} data-status={order.status}>
      <Link href="/admin" className="muted small">← All orders</Link>
      <div className="order-head">
        <div>
          <h1 style={{ marginBottom: 0 }}>Order #{order.order_number}</h1>
          <div className="muted">
            {order.customer_name || "Customer"} · placed {formatDateTime(store, order.created_at)}
          </div>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <StatusTrail status={order.status} />

      <div className="card">
        <h2>Items to pack</h2>
        <table className="lines">
          <thead>
            <tr>
              <th>Qty</th>
              <th>Item</th>
              <th className="num">Price</th>
              <th className="num">Line total</th>
            </tr>
          </thead>
          <tbody>
            {order.order_items?.map((i) => (
              <tr key={i.id}>
                <td><strong>{i.quantity}</strong></td>
                <td>
                  {i.product_name}{" "}
                  {i.age_restricted ? <span className="age-badge" title="Check ID at collection">18+</span> : null}
                </td>
                <td className="num">{formatMoney(store, i.price_at_order)}</td>
                <td className="num">{formatMoney(store, i.quantity * Number(i.price_at_order))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {Number(order.service_charge) > 0 ? (
          <div className="totals service-charge">
            <span>Service charge</span>
            <span>{formatMoney(store, Number(order.service_charge))}</span>
          </div>
        ) : null}
        <div className="totals">
          <span>To take in store</span>
          <span>{formatMoney(store, order.total)}</span>
        </div>
        {order.order_items?.some((i) => i.age_restricted) ? (
          <div className="notice error" style={{ marginBottom: "0.75rem" }}>
            <strong>ID check:</strong> this order contains 18+ items. Check photo ID (Challenge 25) before handing over.
          </div>
        ) : null}
        {order.notes ? (
          <div className="notice info">
            <strong>Customer note:</strong> {order.notes}
          </div>
        ) : null}
      </div>

      {error ? <div className="notice error">{error}</div> : null}

      <div className="row">
        {order.status === "placed" ? (
          <button className="btn" disabled={busy} onClick={() => setStatus("packed")}>
            {busy ? "Saving…" : "Mark Packed & Ready"}
          </button>
        ) : null}
        {order.status === "packed" ? (
          <button className="btn" disabled={busy} onClick={() => setStatus("collected")}>
            {busy ? "Saving…" : "Mark Collected"}
          </button>
        ) : null}
        {store && order.status !== "placed" ? (
          <button className="btn secondary" onClick={() => downloadBill(store, order).catch((e) => setError(`Could not make the bill: ${(e as Error).message}`))}>
            Download bill (PDF)
          </button>
        ) : null}
        {order.packed_at ? <span className="muted small">Packed {formatDateTime(store, order.packed_at)}</span> : null}
        {order.collected_at ? <span className="muted small">· Collected {formatDateTime(store, order.collected_at)}</span> : null}
      </div>
    </div>
  );
}
