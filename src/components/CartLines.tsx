"use client";

import { useStore } from "@/lib/store-config";
import { formatMoney, productImage } from "@/lib/format";
import { MAX_QTY, type CartLine } from "@/lib/cart";
import { GroceryIcon, iconForProduct } from "./GroceryIcons";

export function CartLines({
  lines,
  editable,
  setQuantity,
  remove,
  serviceCharge = 0,
}: {
  lines: CartLine[];
  editable: boolean;
  /** Added to the total and shown on its own line */
  serviceCharge?: number;
  setQuantity?: (id: string, q: number) => void;
  remove?: (id: string) => void;
}) {
  const { store } = useStore();
  const total = lines.reduce((n, l) => n + l.quantity * l.price, 0);
  const saved = lines.reduce((n, l) => n + (l.was_price ? l.quantity * (l.was_price - l.price) : 0), 0);
  return (
    <div className="table-wrap">
      <table className="lines">
        <thead>
          <tr>
            <th className="hide-sm" style={{ width: 60 }}></th>
            <th>Item</th>
            <th className="num hide-sm">Price</th>
            <th>Qty</th>
            <th className="num">Total</th>
            {editable ? <th></th> : null}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.product_id}>
              <td className="hide-sm">
                {l.image_url ? <img className="thumb" src={productImage(l.image_url, 120)} alt="" /> : <span className="thumb thumb-icon"><GroceryIcon name={iconForProduct(l.name, null)} size={34} /></span>}
              </td>
              <td>
                {l.name}{" "}
                {l.age_restricted ? <span className="age-badge" title="ID needed at collection">18+</span> : null}
              </td>
              <td className="num hide-sm">
                {l.was_price ? <s className="was-price">{formatMoney(store, l.was_price)}</s> : null} {formatMoney(store, l.price)}
              </td>
              <td>
                {editable && setQuantity ? (
                  <span className="qty">
                    <button aria-label={`Fewer ${l.name}`} onClick={() => setQuantity(l.product_id, l.quantity - 1)}>−</button>
                    <span>{l.quantity}</span>
                    <button
                      aria-label={`More ${l.name}`}
                      disabled={l.quantity >= MAX_QTY}
                      onClick={() => setQuantity(l.product_id, l.quantity + 1)}
                    >
                      +
                    </button>
                  </span>
                ) : (
                  l.quantity
                )}
              </td>
              <td className="num">{formatMoney(store, l.price * l.quantity)}</td>
              {editable && remove ? (
                <td className="num">
                  <button className="btn secondary small remove-btn" aria-label={`Remove ${l.name}`} onClick={() => remove(l.product_id)}>
                    ✕ Remove
                  </button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {saved > 0.004 ? (
        <div className="totals savings">
          <span>Offer savings</span>
          <span>−{formatMoney(store, saved)}</span>
        </div>
      ) : null}
      {serviceCharge > 0 ? (
        <div className="totals service-charge">
          <span>Service charge</span>
          <span>{formatMoney(store, serviceCharge)}</span>
        </div>
      ) : null}
      <div className="totals">
        <span>Total</span>
        <span>{formatMoney(store, total + serviceCharge)}</span>
      </div>
    </div>
  );
}
