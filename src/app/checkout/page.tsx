"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, errorMessage } from "@/lib/supabase";
import { useSyncedCart } from "@/lib/useSyncedCart";
import { useStore, usePageTitle } from "@/lib/store-config";
import { useAuth } from "@/lib/auth";
import { CartLines } from "@/components/CartLines";
import { RequireCustomer, Spinner } from "@/components/Guards";
import { SlideToConfirm } from "@/components/Fresh";
import { formatMoney } from "@/lib/format";

function Checkout() {
  usePageTitle("Checkout");
  const { store, design } = useStore();
  const { profile } = useAuth();
  const router = useRouter();
  const { lines, ready, synced, removed, clear, resync } = useSyncedCart();
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready || !synced) return <Spinner label="Checking your basket…" />;
  const charge = Number(store?.service_charge) || 0;
  const total = lines.reduce((n, l) => n + l.price * l.quantity, 0) + charge;

  if (lines.length === 0) {
    return (
      <div className="empty">
        {removed.length ? (
          <div className="notice info narrow">No longer available: {removed.join(", ")}.</div>
        ) : null}
        <p className="muted">Your basket is empty.</p>
        <Link href="/shop" className="btn">Browse products</Link>
      </div>
    );
  }

  async function placeOrder() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc("place_order", {
      p_items: lines.map((l) => ({ product_id: l.product_id, quantity: l.quantity })),
      p_notes: notes,
    });
    if (error) {
      setBusy(false);
      setError(errorMessage(error));
      await resync(); // drop anything that just went out of stock
      return;
    }
    clear();
    const order = data as { order_number: number };
    router.replace(`/orders?placed=${order.order_number}`);
  }

  return (
    <div className="stack">
      <h1>Checkout</h1>
      {removed.length ? (
        <div className="notice info">No longer available and removed: {removed.join(", ")}.</div>
      ) : null}
      <div className="card">
        <h2>Order summary</h2>
        <CartLines lines={lines} editable={false} serviceCharge={charge} />
      </div>
      <div className="card">
        <h2>Collection</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Collect from <strong>{store?.name}</strong>
          {store?.address ? <>, {store.address}</> : null}. You&apos;ll pay in store when you collect.
          {profile?.full_name ? <> The order will be under the name <strong>{profile.full_name}</strong>.</> : null}
        </p>
        {store?.opening_hours ? <p className="small muted">Opening hours: {store.opening_hours}</p> : null}
        {lines.some((l) => l.age_restricted) ? (
          <div className="notice info" style={{ marginBottom: "1rem" }}>
            Your order includes 18+ items. Please bring photo ID when you collect. We can&apos;t hand them over without it.
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="notes">Notes for the shop (optional)</label>
          <textarea id="notes" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error ? <div className="notice error" style={{ marginTop: "1rem" }}>{error}</div> : null}
        <div className="row spread" style={{ marginTop: "1rem" }}>
          <Link href="/cart" className="btn secondary">Back to basket</Link>
          {design === "fresh" ? (
            <SlideToConfirm
              label={`Slide to order · ${formatMoney(store, total)}`}
              srLabel={`Place order, pay ${formatMoney(store, total)} in store`}
              onConfirm={placeOrder}
              disabled={busy}
            />
          ) : (
            <button className="btn" onClick={placeOrder} disabled={busy}>
              {busy ? "Placing order…" : "Place order (pay in store)"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <RequireCustomer>
      <Checkout />
    </RequireCustomer>
  );
}
