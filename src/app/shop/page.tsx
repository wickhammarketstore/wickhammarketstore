"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { ProductCard, BasketBar } from "@/components/ProductCard";
import { ProductDetail } from "@/components/ProductDetail";
import type { Offer, Product } from "@/lib/types";
import { PRODUCT_COLUMNS, fetchBestSellerIds, isOnOffer, offerBadge, offerCovers, useOffers } from "@/lib/offers";
import { OfferCards } from "@/components/Offers";
import { CategoryCards, AGE_ONLY } from "@/components/HomeBlocks";
import { Spinner } from "@/components/Guards";
import { GroceryIcon } from "@/components/GroceryIcons";
import { categoryHref } from "@/lib/format";

const OTHER = "Other";
const OFFERS = "Offers";
const BEST = "Best sellers";

function Catalog() {
  const { store } = useStore();
  usePageTitle("Shop");
  const params = useSearchParams();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const asked = params.get("category");
  const [category, setCategory] = useState<string>(() =>
    params.get("offer") ? `offer:${params.get("offer")}` : asked === OFFERS || asked === BEST ? asked : "All");
  useEffect(() => {
    if (asked && asked !== OFFERS && asked !== BEST && asked !== "All") router.replace(categoryHref(asked));
  }, [asked, router]);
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

  const searchItems = useMemo(() => {
    if (!q) return [];
    const list = (products ?? []).filter((p) => p.name.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q));
    return [...list.filter((p) => p.image_url), ...list.filter((p) => !p.image_url)];
  }, [products, q]);

  const specialItems = useMemo(() => {
    if (!special) return [];
    const match = (p: Product) => !q || p.name.toLowerCase().includes(q);
    if (category === BEST) return bestSellers.filter(match);
    if (pickedOffer) return onOffer.filter((p) => offerCovers(pickedOffer, p) && match(p));
    return onOffer.filter(match);
  }, [special, category, bestSellers, onOffer, pickedOffer, q]);

  function pickCategory(c: string) {
    if (c !== "All" && c !== OFFERS && c !== BEST && !c.startsWith("offer:")) { router.push(categoryHref(c)); return; }
    setCategory(c);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const heading = pickedOffer ? pickedOffer.title : category === OFFERS ? "Offers" : category === BEST ? "Best sellers" : "Shop";
  const mainCats = categoryOrder.filter((c) => c !== OTHER && !AGE_ONLY.test(c));
  const ageCats = categoryOrder.filter((c) => AGE_ONLY.test(c));

  return (
    <div className="shop shop-v2">
      <header className="catpage-head shop-head">
        <span className="catpage-icon"><GroceryIcon name="bag" size={44} /></span>
        <div className="catpage-title">
          <h1>{heading}</h1>
          <p>
            {pickedOffer?.subtitle ? pickedOffer.subtitle + " · " : ""}
            {products ? `${special ? specialItems.length : products.length} products` : "Loading…"} · Order online, pay and collect in store
          </p>
        </div>
      </header>
      <label className="search-pill catpage-search">
        <span aria-hidden="true">⌕</span>
        <input type="search" placeholder="Search all products" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search products" />
      </label>
      {special ? <button className="link-button shop-back" onClick={() => pickCategory("All")}>← All categories</button> : null}

      {error ? <div className="notice error">{error}</div> : null}
      {products === null && !error ? <Spinner label="Loading products…" /> : null}

      {/* Searching: every match, full width */}
      {q && !special ? (
        <section className="cat-section">
          <div className="cat-heading"><h2>Results for “{query.trim()}” <span className="muted">({searchItems.length})</span></h2></div>
          {products && !searchItems.length ? <div className="empty muted">No products match “{query}”.</div> : null}
          <div className="pcard-grid catpage-grid" data-testid="catalog">
            {searchItems.map((p) => <ProductCard key={p.id} p={p} onOpen={openProduct} />)}
          </div>
        </section>
      ) : null}

      {/* Offers / best sellers / one offer */}
      {special ? (
        <section className="cat-section">
          {pickedOffer ? <div className="cat-heading"><h2><span className="offer-chip">{offerBadge(pickedOffer)}</span> {pickedOffer.title}</h2>
            <button className="link-button see-all" onClick={() => pickCategory(OFFERS)}>All offers →</button></div> : null}
          {pickedOffer && !specialItems.length && products ? <div className="empty muted">This offer has nothing in stock right now.</div> : null}
          {products && !specialItems.length && q ? <div className="empty muted">No products match “{query}”.</div> : null}
          <div className="pcard-grid catpage-grid" data-testid="catalog">
            {specialItems.map((p) => <ProductCard key={p.id} p={p} rank={category === BEST ? bestSellers.indexOf(p) + 1 : undefined} onOpen={openProduct} />)}
          </div>
        </section>
      ) : null}

      {/* Browsing: offers, best sellers, then every category as a card that opens its own page */}
      {browsingAll && products ? (
        <>
          {liveOffers.length ? (
            <section className="shop-offers" aria-label="Offers">
              <div className="cat-heading"><h2>Offers this week</h2>
                {onOffer.length ? <button className="link-button see-all" onClick={() => pickCategory(OFFERS)}>All {onOffer.length} deals →</button> : null}
              </div>
              <OfferCards offers={liveOffers} onPick={(o) => pickCategory(`offer:${o.id}`)} className="offer-row" />
            </section>
          ) : null}

          {bestSellers.length ? (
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

          <section className="cat-section" aria-labelledby="all-cats">
            <div className="cat-heading"><h2 id="all-cats">Shop by category</h2><span className="muted small">{categoryOrder.length} departments</span></div>
            <CategoryCards categories={[...mainCats, ...ageCats]} counts={counts} />
            {ageCats.length ? <p className="muted small shop-age-note"><span className="age-badge">18+</span> Photo ID needed when you collect age-restricted items.</p> : null}
            {counts.get(OTHER) ? <p className="muted small">Plus {counts.get(OTHER)} other products: search above to find them.</p> : null}
          </section>
        </>
      ) : null}

      <AnimatePresence>
        {openId && byId.get(openId) ? (
          <ProductDetail key={openId} product={byId.get(openId)!} onClose={closeProduct}
            onCategory={(c) => { closeProduct(); setTimeout(() => router.push(categoryHref(c)), 50); }} />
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
