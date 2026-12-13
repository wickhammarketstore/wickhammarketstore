"use client";

/* Fresh design: animated basket hero, category tiles, trust strip, promo banners. */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store-config";
import { AnimatePresence, motion } from "motion/react";
import { GroceryIcon, iconForCategory, pastelFor } from "./GroceryIcons";
import { cloudinaryImage, productImage } from "@/lib/format";
import type { Store } from "@/lib/types";

type Slide = {
  word: string; title: string; text?: string; bg?: string; items?: string[]; image?: string;
  /** full: the photo fills the whole hero (Boutique style) instead of floating on the colour block */
  full?: boolean;
  /** small print under the text, e.g. "18+ · Please drink responsibly" */
  note?: string;
  category?: string; href?: string; link?: string;
};
const EASE = [0.2, 0.8, 0.2, 1] as const;

// Where items sit in the basket (up to 5), as % of the stage
const SPOTS = [
  { left: 14, bottom: 40, size: 34, rot: -12 },
  { left: 33, bottom: 44, size: 38, rot: 6 },
  { left: 52, bottom: 42, size: 34, rot: -4 },
  { left: 68, bottom: 39, size: 30, rot: 14 },
  { left: 26, bottom: 50, size: 26, rot: 18 },
];

function Basket({ part }: { part: "back" | "front" }) {
  if (part === "back")
    return (
      <svg className="fb-back" viewBox="0 0 400 300" overflow="visible" aria-hidden="true">
        <path d="M70 170 C70 -45, 330 -45, 330 170" fill="none" stroke="var(--brand)" strokeWidth="16" strokeLinecap="round" />
        <path d="M70 170 C70 -45, 330 -45, 330 170" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" opacity=".7" />
      </svg>
    );
  return (
    <svg className="fb-front" viewBox="0 0 400 160" aria-hidden="true">
      <path d="M28 8 H372 L340 150 Q338 156 330 156 H70 Q62 156 60 150 Z" fill="var(--brand)" />
      {[0, 1, 2].map((r) =>
        Array.from({ length: 9 }, (_, c) => (
          <rect key={`${r}-${c}`} x={66 + c * 30 + r * 4} y={34 + r * 36} width={20 - r * 1.5} height={22} rx={6}
            fill="color-mix(in srgb, var(--brand) 62%, #000)" />
        )),
      )}
      <rect x="20" y="0" width="360" height="18" rx="9" fill="var(--accent)" />
      <rect x="20" y="0" width="360" height="6" rx="3" fill="#fff" opacity=".25" />
    </svg>
  );
}

export function FreshHero() {
  const { store } = useStore();
  const slides: Slide[] = store?.hero_slides?.length
    ? (store.hero_slides as Slide[])
    : [{ word: "SHOP", title: store?.name ?? "Shop", items: ["bag"] }];
  const [i, setI] = useState(0);
  const paused = useRef(false);
  const n = slides.length;
  const go = useCallback((k: number) => setI(((k % n) + n) % n), [n]);

  useEffect(() => {
    if (n < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (!paused.current && document.visibilityState === "visible") setI((x) => (x + 1) % n); }, 5200);
    return () => clearInterval(t);
  }, [n]);

  const s = slides[i];
  const items = (s.items ?? []).slice(0, SPOTS.length);
  const href = s.href ?? (s.category ? `/shop?category=${encodeURIComponent(s.category)}` : null);

  return (
    <section
      className={`fresh-hero hero ${s.full ? "is-full" : ""}`}
      style={{ "--slide-bg": s.bg ?? "var(--bg)" } as CSSProperties}
      onMouseEnter={() => (paused.current = true)}
      onMouseLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)}
      onBlur={() => (paused.current = false)}
      aria-roledescription="carousel"
    >
      <AnimatePresence initial={false}>
        {s.full && s.image ? (
          <motion.div key={`bg${i}`} className="fresh-fullbg" aria-hidden="true"
            initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: EASE }}>
            <img src={cloudinaryImage(s.image, { width: 1800, height: 900, crop: "fill" })} alt="" />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <AnimatePresence mode="popLayout" initial={false}>
        {s.full ? null : <motion.div key={`w${i}`} className="fresh-word" aria-hidden="true" style={{ "--len": s.word.length } as CSSProperties}
          initial={{ opacity: 0, y: 40, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -30 }}
          transition={{ duration: 0.7, ease: EASE }}>{s.word}</motion.div>}
      </AnimatePresence>
      <div className="fresh-inner">
        <AnimatePresence mode="wait" initial={false}>
          {s.full ? null : <motion.div key={`s${i}`} className={`fresh-stage ${s.image ? "has-photo" : ""}`}
            initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.45, ease: EASE }}>
            {s.image ? (
              <motion.img className="fresh-photo" src={cloudinaryImage(s.image, { width: 760, height: 860, crop: "fill" })} alt=""
                initial={{ y: 40, rotate: -3 }} animate={{ y: 0, rotate: -2 }} transition={{ type: "spring", stiffness: 120, damping: 14 }} />
            ) : (
              <>
                <Basket part="back" />
                {items.map((name, k) => {
                  const p = SPOTS[k];
                  return (
                    <motion.div key={name + k} className="fresh-item"
                      style={{ left: `${p.left}%`, bottom: `${p.bottom}%`, width: `${p.size}%` }}
                      initial={{ y: -320, rotate: p.rot - 35, opacity: 0 }} animate={{ y: 0, rotate: p.rot, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 170, damping: 13, delay: 0.15 + k * 0.1 }}>
                      <GroceryIcon name={name} size={200} />
                    </motion.div>
                  );
                })}
                <Basket part="front" />
              </>
            )}
            <div className="fresh-shadow" />
          </motion.div>}
        </AnimatePresence>
        <motion.div className="fresh-copy" aria-live="polite" key={`c${i}`}
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE, delay: 0.1 }}>
          <p className="fresh-eyebrow">
            {s.full && store?.icon_url ? <img className="fresh-crest" src={cloudinaryImage(store.icon_url, { width: 120 })} alt="" /> : null}
            {store?.name}
          </p>
          <h1>
            {s.title}
            {s.note ? <span className="age-badge hero-age" title="Photo ID needed at collection">18+</span> : null}
          </h1>
          {s.text ? <p className="fresh-text">{s.text}</p> : null}
          {/* Always rendered so every slide keeps the same layout; only age-restricted slides fill it. */}
          <p className="fresh-note" aria-hidden={!s.note}>{s.note ?? ""}</p>
          {/* One clear action per slide; account links live in the header and the closing band. */}
          <Link href={href ?? "/shop"} className="btn hero-go">
            {href ? s.link ?? (s.category ? `Shop ${s.category}` : "Find out more") : "Start shopping"} <span aria-hidden="true">→</span>
          </Link>
        </motion.div>
      </div>
      {n > 1 ? (
        <div className="fresh-controls">
          <button className="fresh-arrow" aria-label="Previous slide" onClick={() => go(i - 1)}>‹</button>
          <div className="fresh-dots" role="tablist" aria-label="Slides">
            {slides.map((sl, k) => (
              <button key={k} role="tab" aria-selected={k === i} aria-label={sl.title} className={k === i ? "on" : ""} onClick={() => go(k)} />
            ))}
          </div>
          <button className="fresh-arrow" aria-label="Next slide" onClick={() => go(i + 1)}>›</button>
        </div>
      ) : null}
    </section>
  );
}

/** A category's image setting, normalised: full-bleed photo, cut-out, product pack shots, or none (drawn icon). */
function categoryImage(store: { category_images?: Store["category_images"] } | null, c: string) {
  const v = store?.category_images?.[c];
  if (!v) return null;
  if (typeof v === "string") return { image: v, cutout: false };
  if ("products" in v) return v.products.length ? { image: v.products[0], cutout: true, products: v.products } : null;
  return { image: v.image, cutout: !!v.cutout };
}

/** Tobacco and vape categories: no product pictures (UK advertising rules), just an 18+ label. */
const AGE_ONLY = /cigar|tobacco|vape|nicotine/i;

/** Up to three pack shots fanned across a tile; their white backgrounds blend into the tile colour. */
function PackShots({ urls, size }: { urls: string[]; size: number }) {
  return (
    <span className="pack-shots" aria-hidden="true">
      {urls.slice(0, 3).map((u, k) => (
        <img key={u} className={`pack-shot pack-shot-${k}`} src={productImage(u, size, "tight")} alt="" loading="lazy" decoding="async" />
      ))}
    </span>
  );
}

/** Pastel category tiles with drawn icons. */
export function FreshCategories({ categories, title = "Shop by category" }: { categories: string[]; title?: string }) {
  const { store } = useStore();
  if (!categories.length) return null;
  return (
    <div className="fresh-cats">
      <div className="fresh-cats-head">
        <h2>{title}</h2>
        <Link href="/shop" className="fresh-link">View all →</Link>
      </div>
      <div className="fresh-cats-grid">
        {categories.map((c, k) => {
          const pic = categoryImage(store, c);
          return (
          <Link key={c} href={`/shop?category=${encodeURIComponent(c)}`} className={`fresh-cat ${k === 0 ? "main" : ""} ${pic && !pic.cutout ? "has-photo" : ""}`} style={{ background: pastelFor(c) }}>
            {pic && !pic.cutout ? (
              <img className="fresh-cat-photo" src={cloudinaryImage(pic.image, { width: k === 0 ? 900 : 480, height: k === 0 ? 420 : 360, crop: "fill" })} alt="" loading="lazy" decoding="async" />
            ) : pic?.products ? (
              <PackShots urls={pic.products} size={240} />
            ) : pic ? (
              <img className="fresh-cat-icon fresh-cat-cutout" src={pic.image} alt="" loading="lazy" decoding="async" />
            ) : (
              <GroceryIcon name={iconForCategory(c)} size={84} className="fresh-cat-icon" />
            )}
            {AGE_ONLY.test(c) ? <span className="age-badge fresh-cat-age">18+</span> : null}
            <span className="fresh-cat-name">{c}</span>
            <span className="fresh-cat-go" aria-hidden="true">→</span>
          </Link>
          );
        })}
      </div>
    </div>
  );
}

export function FreshHighlights() {
  const { store } = useStore();
  const h = store?.highlights ?? [];
  if (!h.length) return null;
  return (
    <ul className="fresh-trust">
      {h.map((x) => (
        <li key={x.title}>
          <span className="fresh-trust-icon"><GroceryIcon name={x.icon ?? "bag"} size={30} /></span>
          <span><strong>{x.title}</strong>{x.text ? <small>{x.text}</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}

export function FreshPromos() {
  const { store } = useStore();
  const promos = store?.promos ?? [];
  if (!promos.length) return null;
  return (
    <div className="fresh-promos">
      {promos.map((p) => {
        const href = p.href ?? (p.category ? `/shop?category=${encodeURIComponent(p.category)}` : "/shop");
        return (
          <Link key={p.title} href={href} className="fresh-promo" style={{ background: p.bg ?? pastelFor(p.title) }}>
            <span className="fresh-promo-copy">
              <span className="fresh-promo-title">{p.title}</span>
              {p.text ? <span className="fresh-promo-text">{p.text}</span> : null}
              {p.note ? <span className="promo-note"><span className="age-badge">18+</span> {p.note}</span> : null}
              <span className="btn small">Shop now →</span>
            </span>
            {p.image ? (
              <span className="fresh-promo-photo" aria-hidden="true">
                <img src={cloudinaryImage(p.image, { width: 480, height: 480, crop: "fill" })} alt="" loading="lazy" decoding="async" />
              </span>
            ) : (
              <span className="fresh-promo-art" aria-hidden="true">
                {(p.items ?? []).slice(0, 3).map((it, k) => <GroceryIcon key={it + k} name={it} size={k === 0 ? 120 : 84} />)}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

/** Smoothie-style expanding panels: hovering (or focusing) a panel widens it and fills it with colour. */
/** One bold word for a category's closed panel, e.g. "Beers, Wines & Spirits" -> "WINES". */
const PANEL_WORDS: Record<string, string> = {
  "Beers, Wines & Spirits": "WINES", "Chocolate & Sweets": "SWEETS", "Biscuits & Snacks": "SNACKS",
  "Soft Drinks": "DRINKS", "Food Cupboard": "CUPBOARD", "Fresh & Chilled": "FRESH", "Fruit & Veg": "FRUIT",
  "Rolling Tobacco": "TOBACCO", "Vapes & Nicotine": "VAPES", "Health & Beauty": "BEAUTY", "Pet Care": "PETS",
};
function panelWord(c: string) {
  return (PANEL_WORDS[c] ?? c.split(/[\s,&]+/)[0]).toUpperCase();
}

/** Phones and tablets show the panels as a stacked list: the first tap opens a panel, the next one follows it. */
const STACKED = "(max-width: 900px)";

/** One row of expanding panels. `start` keeps the numbering running across rows. */
function PanelRow({ categories, start, open, setOpen }: { categories: string[]; start: number; open: number; setOpen: (k: number) => void }) {
  const { store } = useStore();
  return (
    <div className="fresh-panels" onMouseLeave={() => { if (!window.matchMedia(STACKED).matches) setOpen(0); }}>
      {categories.map((c, k) => {
        const pic = categoryImage(store, c);
        return (
          <Link key={c} href={`/shop?category=${encodeURIComponent(c)}`}
            className={`fresh-panel ${k === open ? "open" : ""} ${pic && !pic.cutout ? "has-photo" : ""}`}
            style={{ "--tint": pastelFor(c) } as CSSProperties}
            aria-label={`${c}: view products`}
            onMouseEnter={() => { if (!window.matchMedia(STACKED).matches) setOpen(k); }}
            onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setOpen(k); }}
            onClick={(e) => { if (k !== open) { e.preventDefault(); setOpen(k); } }}>
            <span className="fp-word" aria-hidden="true" style={{ "--len": panelWord(c).length } as CSSProperties}>{panelWord(c)}</span>
            <span className="fp-num">{String(start + k + 1).padStart(2, "0")}</span>
            {AGE_ONLY.test(c) ? <span className="age-badge fp-age">18+</span> : null}
            {pic?.products ? (
              <PackShots urls={pic.products} size={320} />
            ) : pic?.cutout ? (
              <img className="fp-icon fp-cutout" src={pic.image} alt="" loading="lazy" decoding="async" />
            ) : pic ? (
              <img className="fp-photo" src={cloudinaryImage(pic.image, { width: 760, height: 520, crop: "fill" })} alt="" loading="lazy" decoding="async" />
            ) : (
              <GroceryIcon name={iconForCategory(c)} size={160} className="fp-icon" />
            )}
            <span className="fp-name">{c}</span>
            <span className="fp-go">View more <span aria-hidden="true">→</span></span>
          </Link>
        );
      })}
    </div>
  );
}

/** Expanding category panels in rows of six (one stacked list on phones). */
export function FreshCategoryPanels({ categories, perRow = 6 }: { categories: string[]; perRow?: number }) {
  // Open panel per row. Side by side every row has one open; stacked (phones) only one in the whole list.
  const [opens, setOpens] = useState<number[]>([]);
  const [stacked, setStacked] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(STACKED);
    const update = () => { setStacked(mq.matches); setOpens([]); };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  if (!categories.length) return null;
  const openIn = (row: number) => opens[row] ?? (stacked && row > 0 ? -1 : 0);
  const setOpenIn = (row: number) => (k: number) =>
    setOpens((prev) => stacked
      ? Array.from({ length: Math.max(prev.length, row + 1, 8) }, (_, i) => (i === row ? k : -1))
      : Object.assign([...prev], { [row]: k }));
  const rows: string[][] = [];
  for (let i = 0; i < categories.length; i += perRow) rows.push(categories.slice(i, i + perRow));
  // Don't leave a lonely last row of one or two: borrow from the row before.
  if (rows.length > 1 && rows[rows.length - 1].length < 3) {
    const last = rows.pop()!, prev = rows.pop()!;
    const all = [...prev, ...last], half = Math.ceil(all.length / 2);
    rows.push(all.slice(0, half), all.slice(half));
  }
  return (
    <div className="fresh-panel-rows">
      {rows.map((r, i) => (
        <PanelRow key={r.join("|")} categories={r} start={rows.slice(0, i).reduce((n, x) => n + x.length, 0)} open={openIn(i)} setOpen={setOpenIn(i)} />
      ))}
    </div>
  );
}

/** "Slide to place order" (from the swipe-to-pay pattern). Drag the knob to the end, or press it. */
export function SlideToConfirm({ label, srLabel, onConfirm, disabled }: { label: string; /** accessible name of the knob button (defaults to label) */ srLabel?: string; onConfirm: () => void; disabled?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [done, setDone] = useState(false);
  const drag = useRef<{ start: number; max: number } | null>(null);
  const moved = useRef(false); // a drag (even a short one) must never count as a press
  const confirm = () => { if (disabled || done) return; setDone(true); onConfirm(); };
  useEffect(() => { if (!disabled) setDone(false); if (disabled) setX(0); }, [disabled]);
  return (
    <div className={`slide-confirm ${done ? "done" : ""}`} ref={track} aria-disabled={disabled}>
      <span className="slide-label" style={{ opacity: Math.max(0, 1 - x / 160) }}>{done ? "Placing order…" : label}</span>
      <span className="slide-chevrons" aria-hidden="true">›››</span>
      <button
        type="button"
        className="slide-knob"
        style={{ transform: `translateX(${x}px)` }}
        disabled={disabled}
        onClick={() => { if (moved.current) { moved.current = false; return; } confirm(); }}
        onPointerDown={(e) => {
          const max = (track.current?.clientWidth ?? 300) - (e.currentTarget.offsetWidth + 12);
          drag.current = { start: e.clientX - x, max };
          moved.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const nx = Math.min(drag.current.max, Math.max(0, e.clientX - drag.current.start));
          if (Math.abs(nx) > 4) moved.current = true;
          setX(nx);
        }}
        onPointerUp={() => {
          const d = drag.current; drag.current = null;
          if (d && x >= d.max * 0.85) { setX(d.max); confirm(); } else setX(0);
        }}
      >
        <span aria-hidden="true">→</span>
        <span className="sr-only">{srLabel ?? label}</span>
      </button>
    </div>
  );
}

/** Below the hero: the shopfront as a soft, low-contrast backdrop with a welcome and the trust strip. */
export function FreshWelcome() {
  const { store } = useStore();
  if (!store) return null;
  const photo = store.hero_image_url;
  return (
    <section className="welcome-band">
      {photo ? <img className="welcome-bg" src={cloudinaryImage(photo, { width: 1800, height: 700, crop: "fill" })} alt="" aria-hidden="true" /> : null}
      <div className="welcome-inner">
        <div className="welcome-copy">
          {store.icon_url ? <img className="welcome-crest" src={cloudinaryImage(store.icon_url, { width: 120 })} alt="" /> : null}
          <div>
            <p className="welcome-eyebrow">Welcome to</p>
            <h2>{store.name}</h2>
            {store.tagline ? <p className="welcome-tagline">{store.tagline}</p> : null}
            {store.address ? <p className="welcome-address">{store.address}</p> : null}
            <Link href="/why-shop-local" className="fresh-link welcome-why">Why shop local? →</Link>
          </div>
        </div>
        <FreshHighlights />
      </div>
    </section>
  );
}

/** In-store services on a blurred photo of the counter (blurred by Cloudinary, so no product is recognisable). */
export function FreshServices({ backdrop }: { backdrop?: string }) {
  const { store } = useStore();
  const services = store?.services ?? [];
  if (!services.length) return null;
  return (
    <section className="services-band">
      {backdrop ? (
        <img className="services-bg" src={cloudinaryImage(backdrop, { width: 1400, height: 600, crop: "fill", effect: "e_blur:2000" })} alt="" aria-hidden="true" />
      ) : null}
      <div className="services-inner">
        <div className="services-head">
          <h2>In-store services</h2>
          <p>More than a shop: everyday services under one roof.</p>
        </div>
        <ul className="services-grid">
          {services.map((s) => (
            <li key={s.title} className="service">
              <span className="service-icon"><GroceryIcon name={s.icon ?? "bag"} size={40} /></span>
              <span className="service-text"><strong>{s.title}</strong>{s.text ? <small>{s.text}</small> : null}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
