"use client";

import { useCart, MAX_QTY } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import type { Product } from "@/lib/types";
import { flyToBasket } from "@/lib/fly";

/** The product picture next to the button that was pressed (shop card or product view). */
const pictureFor = (el: HTMLElement) => el.closest(".pcard")?.querySelector(".pcard-art") ?? el.closest(".pd-sheet")?.querySelector(".pd-photo-wrap");

/** Round "+" button that turns into a quantity stepper once the product is in the basket. */
export function AddButton({ product, large = false }: { product: Product; large?: boolean }) {
  const { add, lines, setQuantity } = useCart();
  const { role } = useAuth();
  // Staff previewing the shop can't place orders, so don't offer to fill a basket.
  if (role === "staff") return large ? <span className="staff-no-order">Staff view · ordering off</span> : null;
  const inCart = lines.find((l) => l.product_id === product.id)?.quantity ?? 0;
  if (inCart > 0) {
    return (
      <span className={`stepper ${large ? "stepper-lg" : ""}`} role="group" aria-label={`${product.name} quantity`}>
        <button aria-label={inCart === 1 ? `Remove ${product.name} from basket` : `One fewer ${product.name}`}
          onClick={() => setQuantity(product.id, inCart - 1)}>{inCart === 1 ? "×" : "−"}</button>
        <span aria-live="polite">{inCart}</span>
        <button aria-label={`One more ${product.name}`} onClick={(e) => { flyToBasket(pictureFor(e.currentTarget)); add(product); }} disabled={inCart >= MAX_QTY}>+</button>
      </span>
    );
  }
  if (large) {
    return (
      <button className="btn add-large" aria-label={`Add ${product.name} to basket`} onClick={(e) => { flyToBasket(pictureFor(e.currentTarget)); add(product); }}>
        Add to basket
      </button>
    );
  }
  return (
    <button className="add-round" aria-label={`Add ${product.name} to basket`} onClick={(e) => { flyToBasket(pictureFor(e.currentTarget)); add(product); }}>
      <span aria-hidden="true">+</span><span className="add-text">Add</span>
    </button>
  );
}
