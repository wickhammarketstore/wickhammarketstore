"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { AddButton } from "@/components/AddButton";
import { ProductDetail } from "@/components/ProductDetail";
import { formatMoney, productImage } from "@/lib/format";
import type { Offer, Product } from "@/lib/types";
import { PRODUCT_COLUMNS, fetchBestSellerIds, isOnOffer, offerBadge, offerCovers, percentSaved, priceOf, useOffers } from "@/lib/offers";
import { OfferCards } from "@/components/Offers";
import { Spinner } from "@/components/Guards";
import { GroceryIcon, iconForCategory, iconForProduct, pastelFor } from "@/components/GroceryIcons";

const OTHER = "Other";
const OFFERS = "Offers";
const BEST = "Best sellers";
/** On the "All" view each category is one swipeable row of this many products. */
const ROW = 10;
/** Categories that must not be dressed up promotionally (tobacco and nicotine). */
const NO_PROMO = /tobacco|cigar|cigarette|vape|nicotine/i;
const NICOTINE = /vape|nicotine/i;

function ProductCard({ p, rank, onOpen }: { p: Product; rank?: number; onOpen: (p: Product) => void }) {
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

/** A big word for the colour-block header: the first word of the category, or SHOP. */
function heroWord(category: string) {
  if (category === OFFERS || category.startsWith("offer:")) return "OFFERS";
  if (category === BEST) return "BEST";
  if (category === "All" || NO_PROMO.test(category)) return "SHOP";
  return (category.split(/[\s&,]+/)[0] || "SHOP").toUpperCase();
}

function BasketBar() {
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

function Catalog() {
  const { store } = useStore();
  usePageTitle("Shop");
  const params = useSearchParams();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>(() =>
    params.get("offer") ? `offer:${params.get("offer")}` : params.get("category") || "All");
  const { offers } = useOffers();
  // Product detail view: ?p=<product id> in the URL (Next keeps useSearchParams in sync with
  // history.pushState), so the browser's Back button closes it and links can be shared.
  const openId = params.get("p");
  const pushedDetail = useRef(false);
  const openProduct = useCallback((p: Product) => {
    const url = new URL(window.location.href); url.searchParams.set("p", p.id);
    window.history.pushState(null, "", url); pushedDetail.current = true;
  }, []);
  const closeProduct = useCallback(() => {
    if (pushedDetail.current) { pushedDetail.current = false; window.history.back(); return; }
    const url = new URL(window.location.href); url.searchParams.delete("p");
    window.history.replaceState(null, "", url);
  }, []);
  const [bestIds, setBestIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const pillsRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("products")
      .select(PRODUCT_COLUMNS)
      .eq("in_stock", true)
      .order("category", { ascending: true })
      .order("name", { ascending: true });
    if (error) setError(errorMessage(error));
    else {
      setError(null);
      setProducts(data as unknown as Product[]);
    }
    fetchBestSellerIds(100).then(setBestIds);
  }, []);

  // Offer changes alter prices: reload products when the live offers change.
  const offersKey = (offers ?? []).map((o) => o.id + o.percent_off).join();
  const firstOffers = useRef(true);
  useEffect(() => {
    if (offers === null) return;
    if (firstOffers.current) { firstOffers.current = false; return; }
    load();
  }, [offersKey, offers, load]);

  useEffect(() => {
    load();
    // Stock changes made in the admin portal appear here instantly.
    const channel = supabase
      .channel("catalog-products")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => load())
      .subscribe();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // Category order comes from the store-config row; anything else follows alphabetically, uncategorised last.
  const categoryOrder = useMemo(() => {
    const present = new Set((products ?? []).map((p) => p.category || OTHER));
    const ordered = (store?.categories ?? []).filter((c) => present.has(c));
    const extra = [...present].filter((c) => !ordered.includes(c) && c !== OTHER).sort();
    return [...ordered, ...extra, ...(present.has(OTHER) ? [OTHER] : [])];
  }, [products, store]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of products ?? []) m.set(p.category || OTHER, (m.get(p.category || OTHER) ?? 0) + 1);
    return m;
  }, [products]);

  const q = query.trim().toLowerCase();
  const browsingAll = category === "All" && !q;
  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);
  const bestSellers = useMemo(() => bestIds.map((id) => byId.get(id)).filter((p): p is Product => !!p), [bestIds, byId]);
  const onOffer = useMemo(() => (products ?? []).filter(isOnOffer), [products]);
  // Only show offer banners that actually cover something in stock.
  const liveOffers = useMemo(
    () => (offers ?? []).filter((o) => (products ?? []).some((p) => offerCovers(o, p) && isOnOffer(p)) || !o.percent_off),
    [offers, products],
  );
  const pickedOffer: Offer | undefined = category.startsWith("offer:") ? (offers ?? []).find((o) => `offer:${o.id}` === category) : undefined;
  const special = category === OFFERS || category === BEST || category.startsWith("offer:");

  const sections = useMemo(() => {
    const match = (p: Product) =>
      !q || p.name.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q);
    return categoryOrder
      .filter((c) => !special && (category === "All" || c === category))
      .map((c) => {
        const items = (products ?? []).filter((p) => (p.category || OTHER) === c && match(p));
        const ordered = [...items.filter((p) => p.image_url), ...items.filter((p) => !p.image_url)];
        return { name: c, total: items.length, items: browsingAll ? ordered.slice(0, ROW) : ordered };
      })
      .filter((s) => s.total > 0);
  }, [products, categoryOrder, category, q, browsingAll, special]);

  const specialItems = useMemo(() => {
    if (!special) return [];
    const match = (p: Product) => !q || p.name.toLowerCase().includes(q);
    if (category === BEST) return bestSellers.filter(match);
    if (pickedOffer) return onOffer.filter((p) => offerCovers(pickedOffer, p) && match(p));
    return onOffer.filter(match);
  }, [special, category, bestSellers, onOffer, pickedOffer, q]);

  const visibleCount = special ? specialItems.length : sections.reduce((n, s) => n + s.total, 0);

  function pickCategory(c: string) {
    setCategory(c);
    window.scrollTo({ top: 0, behavior: "smooth" });
    // keep the chosen pill in view
    requestAnimationFrame(() => {
      const el = pillsRef.current?.querySelector<HTMLElement>(`[data-cat="${CSS.escape(c.startsWith("offer:") ? OFFERS : c)}"]`);
      const rail = pillsRef.current;
      if (!el || !rail) return;
      // Scroll only the pill strip/rail itself, never the page.
      if (rail.scrollHeight > rail.clientHeight + 4) rail.scrollTo({ top: el.offsetTop - rail.clientHeight / 2 + el.offsetHeight / 2, behavior: "smooth" });
      else rail.scrollTo({ left: el.offsetLeft - rail.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
    });
  }

  const word = heroWord(category);
  const bandColour = category === "All" || category === BEST ? "#f6ecd9" : special ? (pickedOffer?.colour || "#fde3d3") : pastelFor(category);
  const heading = pickedOffer ? pickedOffer.title : category === "All" ? "Shop" : category;

  return (
    <div className="shop">
      <section className="shop-hero" style={{ "--band": bandColour, "--len": word.length } as CSSProperties}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={word} className="shop-word" aria-hidden="true"
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.5 }}>
            {word}
          </motion.div>
        </AnimatePresence>
        <div className="shop-hero-inner">
          {/* The big word above already names the category, so the heading is only shown for offers. */}
          <h1 className={pickedOffer ? undefined : "sr-only"}>{heading}</h1>
          <p className="shop-hero-sub">
            {pickedOffer?.subtitle ? pickedOffer.subtitle + " · " : ""}
            {products ? `${category === "All" ? products.length : special ? specialItems.length : counts.get(category) ?? 0} products` : "Loading…"} · Order online, pay and collect in store
          </p>
          <label className="search-pill">
            <span aria-hidden="true">⌕</span>
            <input type="search" placeholder="Search products" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search products" />
          </label>
        </div>
      </section>

      <div className="shop-body">
      <nav className="cat-pills" ref={pillsRef} aria-label="Categories">
        {["All", ...(onOffer.length ? [OFFERS] : []), ...(bestSellers.length ? [BEST] : []), ...categoryOrder].map((c) => {
          const active = category === c || (c === OFFERS && category.startsWith("offer:"));
          const extra = c === OFFERS ? "pill-offers" : c === BEST ? "pill-best" : "";
          return (
            <button key={c} data-cat={c} className={`cat-pill ${extra} ${active ? "active" : ""}`} aria-pressed={active} onClick={() => pickCategory(c)}>
              {c === "All" ? null : c === OFFERS ? <span className="pill-mark" aria-hidden="true">%</span> : c === BEST ? <span className="pill-mark" aria-hidden="true">★</span> : <GroceryIcon name={iconForCategory(c)} size={22} />}
              <span className="pill-label">{c}</span>
              <span className="chip-count">{c === "All" ? products?.length ?? 0 : c === OFFERS ? onOffer.length : c === BEST ? bestSellers.length : counts.get(c) ?? 0}</span>
            </button>
          );
        })}
      </nav>
      <div className="shop-main">

      {error ? <div className="notice error">{error}</div> : null}
      {products === null && !error ? <Spinner label="Loading products…" /> : null}
      {products && visibleCount === 0 ? <div className="empty muted">No products match “{query}”.</div> : null}

      {browsingAll && liveOffers.length ? (
        <section className="shop-offers" aria-label="Offers">
          <div className="cat-heading"><h2>Offers this week</h2>
            {onOffer.length ? <button className="link-button see-all" onClick={() => pickCategory(OFFERS)}>All {onOffer.length} deals →</button> : null}
          </div>
          <OfferCards offers={liveOffers} onPick={(o) => pickCategory(`offer:${o.id}`)} className="offer-row" />
        </section>
      ) : null}

      {browsingAll && bestSellers.length ? (
        <section className="cat-section best-section" aria-labelledby="best-heading">
          <div className="cat-heading">
            <h2 id="best-heading"><span className="best-star" aria-hidden="true">★</span> Best sellers</h2>
            <button className="link-button see-all" onClick={() => pickCategory(BEST)}>See all →</button>
          </div>
          <div className="pcard-row">
            {bestSellers.slice(0, 12).map((p, i) => <ProductCard key={p.id} p={p} rank={i + 1} onOpen={openProduct} />)}
            {bestSellers.length > 12 ? (
              <button className="pcard-more" onClick={() => pickCategory(BEST)}>
                <span>See all</span><strong>{bestSellers.length}</strong><span aria-hidden="true">→</span>
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {special ? (
        <div data-testid="catalog" className="shop-grid-wrap">
          <section className="cat-section">
            <div className="cat-heading">
              <h2>{pickedOffer ? <><span className="offer-chip">{offerBadge(pickedOffer)}</span> {pickedOffer.title}</> : category}</h2>
              {pickedOffer ? <button className="link-button see-all" onClick={() => pickCategory(OFFERS)}>All offers →</button> : null}
            </div>
            {pickedOffer && !specialItems.length && products ? <div className="empty muted">This offer has nothing in stock right now.</div> : null}
            <div className="pcard-grid">
              {specialItems.map((p) => <ProductCard key={p.id} p={p} rank={category === BEST ? bestSellers.indexOf(p) + 1 : undefined} onOpen={openProduct} />)}
            </div>
          </section>
        </div>
      ) : null}

      <div data-testid={special ? undefined : "catalog"} className={browsingAll ? "shop-rows" : "shop-grid-wrap"}>
        {sections.map((s) => (
          <section key={s.name} className="cat-section" aria-labelledby={`cat-${s.name}`}>
            <div className="cat-heading">
              <h2 id={`cat-${s.name}`}>
                {s.name} <span className="muted">({s.total})</span>
              </h2>
              {browsingAll && s.total > s.items.length ? (
                <button className="link-button see-all" onClick={() => pickCategory(s.name)}>See all {s.total} →</button>
              ) : null}
            </div>
            {/(beer|wine|spirit|cigar|tobacco|vape|nicotine)/i.test(s.name) ? (
              <p className="age-note"><span className="age-badge">18+</span> Photo ID needed when you collect.
                {/wine|beer|spirit/i.test(s.name) ? " Please drink responsibly." : ""}</p>
            ) : null}
            <div className={browsingAll ? "pcard-row" : "pcard-grid"}>
              {s.items.map((p) => <ProductCard key={p.id} p={p} onOpen={openProduct} />)}
              {browsingAll && s.total > s.items.length ? (
                <button className="pcard-more" onClick={() => pickCategory(s.name)}>
                  <span>See all</span><strong>{s.total}</strong><span aria-hidden="true">→</span>
                </button>
              ) : null}
            </div>
          </section>
        ))}
      </div>
      </div>
      </div>
      <AnimatePresence>
        {openId && byId.get(openId) ? (
          <ProductDetail key={openId} product={byId.get(openId)!} onClose={closeProduct}
            onCategory={(c) => { closeProduct(); setTimeout(() => pickCategory(c), 50); }} />
        ) : null}
      </AnimatePresence>
      <BasketBar />
    </div>
  );
}

export default function ShopPage() {
  return (
    <Suspense>
      <Catalog />
    </Suspense>
  );
}
