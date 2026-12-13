"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useStore } from "@/lib/store-config";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { formatMoney, productImage } from "@/lib/format";
import type { Product } from "@/lib/types";
import { isOnOffer, percentSaved, priceOf } from "@/lib/offers";
import { GroceryIcon, iconForProduct, pastelFor } from "./GroceryIcons";
import { AddButton } from "./AddButton";

const OTHER = "Other";
const NICOTINE = /vape|nicotine/i;

/** A product tile: photo (or drawn icon), name, price and the add button. */
export function ProductCard({ p, rank, onOpen }: { p: Product; rank?: number; onOpen: (p: Product) => void }) {
  const { store } = useStore();
  const onOffer = isOnOffer(p);
  return (
    <article className={`pcard ${onOffer ? "on-offer" : ""}`} data-product-id={p.id}>
      <div className="pcard-art" style={{ background: pastelFor(p.category || OTHER) }} onClick={() => onOpen(p)}>
        {p.image_url ? (
          <img src={productImage(p.image_url, 400)} alt={p.name} loading="lazy" decoding="async" />
        ) : (
          <GroceryIcon name={iconForProduct(p.name, p.category)} size={96} />
        )}
        {p.age_restricted ? <span className="age-badge pcard-age" title="ID needed at collection">18+</span> : null}
        {onOffer ? <span className="pcard-save">−{percentSaved(p)}%</span> : null}
        {rank ? <span className="pcard-rank" aria-label={`Best seller number ${rank}`}>{rank}</span> : null}
      </div>
      <div className="pcard-body">
        <h3 className="pcard-name"><button className="pcard-link" onClick={() => onOpen(p)}>{p.name}</button></h3>
        {NICOTINE.test(p.category ?? "") ? <span className="nicotine-note">Contains nicotine</span> : null}
        <div className="pcard-foot">
          <span className="price">
            {onOffer ? <s className="was-price">{formatMoney(store, p.price)}</s> : null}
            <span className={onOffer ? "now-price" : undefined}>{formatMoney(store, priceOf(p))}</span>
          </span>
          <AddButton product={p} />
        </div>
      </div>
    </article>
  );
}

/** Floating "View basket" bar (desktop; phones use the Basket tab). */
export function BasketBar() {
  const { count, subtotal, ready } = useCart();
  const { role } = useAuth();
  if (role === "staff") return null;
  const { store } = useStore();
  return (
    <AnimatePresence>
      {ready && count > 0 ? (
        <motion.div className="basket-bar" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}>
          <Link href="/cart" className="basket-bar-link">
            <span className="basket-bar-count">{count}</span>
            <span className="basket-bar-text">{count === 1 ? "1 item" : `${count} items`} · {formatMoney(store, subtotal)}</span>
            <span className="basket-bar-go">View basket <span aria-hidden="true">→</span></span>
          </Link>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
