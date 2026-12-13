"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { motion } from "motion/react";
import { createPortal } from "react-dom";
import type { Product } from "@/lib/types";
import { useStore } from "@/lib/store-config";
import { formatMoney, productImage } from "@/lib/format";
import { isOnOffer, percentSaved, priceOf } from "@/lib/offers";
import { AddButton } from "./AddButton";
import { GroceryIcon, iconForProduct, pastelFor } from "./GroceryIcons";

const NICOTINE = /vape|nicotine/i;
const NO_PHOTOS = /tobacco|cigar|cigarette|vape|nicotine/i;

function Section({ title, children, open = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="pd-section" open={open}>
      <summary>{title}</summary>
      <div className="pd-section-body">{children}</div>
    </details>
  );
}

/** Full product view: photos, price, description and supplier information. Bottom sheet on phones, dialog on desktop. */
export function ProductDetail({ product: p, onClose, onCategory }: { product: Product; onClose: () => void; onCategory?: (c: string) => void }) {
  const { store } = useStore();
  const closeRef = useRef<HTMLButtonElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const photos = NO_PHOTOS.test(p.category ?? "") ? [] : [p.image_url, ...(p.images ?? [])].filter((u): u is string => !!u);
  const d = p.details ?? {};
  const onOffer = isOnOffer(p);
  const allergens = Array.isArray(d.allergens) ? d.allergens.join(", ") : d.allergens;
  const hasInfo = !!(d.ingredients || allergens || d.nutrition?.length || d.storage || d.may_contain);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Esc closes the full-screen photo first, then the product view
      setZoom((z) => { if (z === null) onClose(); return null; });
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("pd-open"); // hides the phone tab bar and basket bar underneath
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      document.body.classList.remove("pd-open");
    };
  }, [onClose]);

  const goTo = (k: number) => {
    setActive(k);
    const el = trackRef.current;
    if (el) el.scrollTo({ left: k * el.clientWidth, behavior: "smooth" });
  };

  // Rendered on <body> so nothing on the page (e.g. the footer near the last products) can sit on top of it.
  return createPortal(
    <motion.div className="pd-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="pd-sheet" role="dialog" aria-modal="true" aria-labelledby="pd-title" data-testid="product-detail"
        initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 32 }}>
        <span className="pd-grabber" aria-hidden="true" />
        <button ref={closeRef} className="pd-close" onClick={onClose} aria-label="Close product details">×</button>

        <div className="pd-grid">
          <div className="pd-media">
            <div className="pd-photo-wrap" style={{ "--tint": pastelFor(p.category || "Other") } as CSSProperties}>
              {photos.length ? (
                <div className="pd-track" ref={trackRef}
                  onScroll={(e) => { const el = e.currentTarget; setActive(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}>
                  {photos.map((u, k) => (
                    <img key={u} src={productImage(u, 700)} alt={k === 0 ? p.name : `${p.name}, photo ${k + 1}`} decoding="async"
                      className="pd-zoomable" onClick={() => setZoom(k)} title="Tap to enlarge" />
                  ))}
                </div>
              ) : (
                <div className="pd-icon"><GroceryIcon name={iconForProduct(p.name, p.category)} size={180} /></div>
              )}
              {photos.length ? (
                <button className="pd-enlarge" onClick={() => setZoom(active)} aria-label="View photo full screen">⤢</button>
              ) : null}
              {p.age_restricted ? <span className="age-badge pd-age">18+</span> : null}
              {onOffer ? <span className="pcard-save pd-save">−{percentSaved(p)}%</span> : null}
            </div>
            {photos.length > 1 ? (
              <div className="pd-thumbs" role="tablist" aria-label="Product photos">
                {photos.map((u, k) => (
                  <button key={u} role="tab" aria-selected={k === active} className={k === active ? "on" : ""} onClick={() => goTo(k)}
                    aria-label={`Photo ${k + 1}`}>
                    <img src={productImage(u, 140)} alt="" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="pd-info">
            {p.category ? (
              <button className="pd-cat" onClick={() => onCategory?.(p.category!)}>{p.category}</button>
            ) : null}
            <h2 id="pd-title" className="pd-name">{p.name}</h2>
            {d.brand || d.pack_size ? (
              <p className="pd-meta">{[d.brand, d.pack_size].filter(Boolean).join(" · ")}</p>
            ) : null}

            <div className="pd-buy">
              <span className="pd-price">
                {onOffer ? <s className="was-price">{formatMoney(store, p.price)}</s> : null}
                <span className={onOffer ? "now-price" : undefined}>{formatMoney(store, priceOf(p))}</span>
              </span>
              <AddButton product={p} large />
            </div>

            {p.age_restricted ? (
              <p className="pd-note"><span className="age-badge">18+</span> Photo ID needed when you collect.
                {/wine|beer|spirit|cider/i.test(p.category ?? "") ? " Please drink responsibly." : ""}</p>
            ) : null}
            {NICOTINE.test(p.category ?? "") ? <p className="pd-note nicotine-note">Contains nicotine, a highly addictive substance.</p> : null}

            {p.description ? <p className="pd-desc">{p.description}</p> : null}
            {d.dietary?.length ? (
              <ul className="pd-tags">{d.dietary.map((t) => <li key={t}>{t}</li>)}</ul>
            ) : null}

            {hasInfo ? (
              <div className="pd-sections">
                {d.ingredients ? <Section title="Ingredients" open><p>{d.ingredients}</p></Section> : null}
                {allergens || d.may_contain ? (
                  <Section title="Allergens" open>
                    {allergens ? <p><strong>Contains: {allergens}</strong></p> : null}
                    {d.may_contain ? <p>May contain: {d.may_contain}</p> : null}
                  </Section>
                ) : null}
                {d.nutrition?.length ? (
                  <Section title="Nutrition">
                    <table className="pd-nutrition">
                      <thead>
                        <tr><th>Typical values</th><th>Per 100g/ml</th>{d.nutrition.some((n) => n.per_serving) ? <th>Per {d.serving_size || "serving"}</th> : null}</tr>
                      </thead>
                      <tbody>
                        {d.nutrition.map((n) => (
                          <tr key={n.name}><td>{n.name}</td><td>{n.per_100 ?? ""}</td>{d.nutrition!.some((x) => x.per_serving) ? <td>{n.per_serving ?? ""}</td> : null}</tr>
                        ))}
                      </tbody>
                    </table>
                  </Section>
                ) : null}
                {d.storage || d.country_of_origin ? (
                  <Section title="Storage & origin">
                    {d.storage ? <p>{d.storage}</p> : null}
                    {d.country_of_origin ? <p>Origin: {d.country_of_origin}</p> : null}
                  </Section>
                ) : null}
              </div>
            ) : (
              <p className="pd-pending">
                Full ingredients and allergen information for this product is on its pack. Ask us in store, or call{store?.phone ? ` ${store.phone}` : " the shop"}, before ordering if you have an allergy.
              </p>
            )}
            <p className="pd-small">
              {d.source ? `Product information from ${d.source}. ` : ""}
              Recipes and packaging can change, so always read the label before eating or drinking.
            </p>
          </div>
        </div>
      </motion.div>
      {zoom !== null && photos[zoom] ? (
        <div className="pd-zoom" role="dialog" aria-modal="true" aria-label={`${p.name}, photo ${zoom + 1} of ${photos.length}`}
          onClick={(e) => e.target === e.currentTarget && setZoom(null)}>
          <button className="pd-zoom-close" onClick={() => setZoom(null)} aria-label="Close photo">×</button>
          {photos.length > 1 ? (
            <>
              <button className="pd-zoom-nav prev" onClick={() => setZoom((zoom + photos.length - 1) % photos.length)} aria-label="Previous photo">‹</button>
              <button className="pd-zoom-nav next" onClick={() => setZoom((zoom + 1) % photos.length)} aria-label="Next photo">›</button>
            </>
          ) : null}
          <img src={productImage(photos[zoom], 1000)} alt={p.name} onClick={() => setZoom(null)} />
          {photos.length > 1 ? <span className="pd-zoom-count">{zoom + 1} / {photos.length}</span> : null}
        </div>
      ) : null}
    </motion.div>,
    document.body,
  );
}
