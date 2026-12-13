"use client";

import Link from "next/link";
import { useSyncedCart } from "@/lib/useSyncedCart";
import { usePageTitle, useStore } from "@/lib/store-config";
import { formatMoney } from "@/lib/format";
import { CartLines } from "@/components/CartLines";
import { Spinner } from "@/components/Guards";

export default function CartPage() {
  usePageTitle("Basket");
  const { lines, ready, setQuantity, remove, removed, clear, subtotal } = useSyncedCart();
  const { store } = useStore();
  const charge = Number(store?.service_charge) || 0;

  if (!ready) return <Spinner />;

  return (
    <div className="stack">
      <h1>Your basket</h1>
      {removed.length ? (
        <div className="notice info">
          No longer available and removed from your basket: {removed.join(", ")}.
        </div>
      ) : null}
      {lines.length === 0 ? (
        <div className="empty">
          <p className="muted">Your basket is empty.</p>
          <Link href="/shop" className="btn">Browse products</Link>
        </div>
      ) : (
        <div className="card">
          <CartLines lines={lines} editable setQuantity={setQuantity} remove={remove} serviceCharge={charge} />
          <div className="row spread" style={{ marginTop: "0.5rem" }}>
            <div className="row">
              <Link href="/shop" className="btn secondary">Keep shopping</Link>
              <button
                className="btn secondary"
                onClick={() => {
                  if (window.confirm("Remove everything from your basket?")) clear();
                }}
              >
                Clear basket
              </button>
            </div>
            <Link href="/checkout" className="btn checkout-cta">
              Checkout · {formatMoney(store, subtotal + charge)} <span className="cta-arrow" aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
