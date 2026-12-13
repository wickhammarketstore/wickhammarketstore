"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { categoryHref } from "@/lib/format";
import type { Product } from "@/lib/types";
import { PRODUCT_COLUMNS, useOffers } from "@/lib/offers";
import { ProductCard, BasketBar } from "@/components/ProductCard";
import { ProductDetail } from "@/components/ProductDetail";
import { Spinner } from "@/components/Guards";
import { GroceryIcon, iconForCategory } from "@/components/GroceryIcons";

const AGE = /beer|wine|cider|spirit|cigar|tobacco|vape|nicotine/i;

/** One category's own page: every product in it, full width, with a search box. */
function CategoryView() {
  const { store } = useStore();
  const params = useSearchParams();
  const router = useRouter();
  const category = params.get("c") ?? "";
  usePageTitle(category || "Shop");
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [present, setPresent] = useState<string[]>([]);
  const { offers } = useOffers();

  // Product detail: ?p=<id>, so Back closes it (same as the shop page).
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

  const load = useCallback(async () => {
    if (!category) return;
    const { data, error } = await supabase
      .from("products").select(PRODUCT_COLUMNS)
      .eq("in_stock", true).eq("category", category)
      .order("name", { ascending: true });
    if (error) setError(errorMessage(error));
    else { setError(null); setProducts(data as unknown as Product[]); }
  }, [category]);

  useEffect(() => {
    setProducts(null); setQuery("");
    load();
    // Stock changes made by staff show up straight away.
    const channel = supabase.channel(`category-${category}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => load())
      .subscribe();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => { supabase.removeChannel(channel); document.removeEventListener("visibilitychange", onVisible); };
  }, [category, load]);

  // Offer changes alter prices.
  const offersKey = (offers ?? []).map((o) => o.id + o.percent_off).join();
  useEffect(() => { if (offers) load(); }, [offersKey, offers, load]);

  // The other categories (with stock) for the strip at the top.
  useEffect(() => {
    supabase.from("products").select("category").eq("in_stock", true)
      .then(({ data }) => setPresent([...new Set((data ?? []).map((p) => p.category).filter(Boolean) as string[])]));
  }, []);
  // Keep the current category's chip in view in the strip.
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".catpage-chip.active");
    const strip = el?.parentElement;
    if (el && strip) strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.offsetWidth / 2 });
  }, [category, present]);
  const others = useMemo(() => (store?.categories ?? []).filter((c) => present.includes(c)), [store, present]);

  const q = query.trim().toLowerCase();
  const items = useMemo(() => {
    const list = (products ?? []).filter((p) => !q || p.name.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q));
    return [...list.filter((p) => p.image_url), ...list.filter((p) => !p.image_url)];
  }, [products, q]);

  if (!category) {
    return <div className="container"><p>Choose a category from the <Link href="/shop">shop</Link>.</p></div>;
  }
  const label = store?.category_cards?.[category]?.label;
  const byId = new Map((products ?? []).map((p) => [p.id, p]));

  return (
    <div className="catpage">
      <header className="catpage-head">
        <span className="catpage-icon"><GroceryIcon name={iconForCategory(category)} size={44} /></span>
        <div className="catpage-title">
          <h1>{category}</h1>
          <p>{products ? `${products.length} product${products.length === 1 ? "" : "s"}` : "Loading…"}{store?.category_cards?.[category]?.note ? ` · ${store.category_cards[category].note}` : ""}</p>
        </div>
      </header>

      {others.length > 1 ? (
        <nav className="catpage-strip" aria-label="Other categories">
          {others.map((c) => (
            <Link key={c} href={categoryHref(c)} className={`catpage-chip ${c === category ? "active" : ""}`} aria-current={c === category ? "page" : undefined}>
              {store?.category_cards?.[c]?.label ?? c}
            </Link>
          ))}
        </nav>
      ) : null}

      <label className="search-pill catpage-search">
        <span aria-hidden="true">⌕</span>
        <input type="search" placeholder={`Search ${label ?? category}`} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${category}`} />
      </label>

      {AGE.test(category) ? (
        <p className="age-note"><span className="age-badge">18+</span> Photo ID needed when you collect.
          {/wine|beer|spirit/i.test(category) ? " Please drink responsibly." : ""}</p>
      ) : null}

      {error ? <div className="notice error">{error}</div> : null}
      {products === null && !error ? <Spinner label="Loading products…" /> : null}
      {products && !products.length ? <div className="empty muted">Nothing in stock here right now.</div> : null}
      {products && products.length && !items.length ? <div className="empty muted">No products match “{query}”.</div> : null}

      <div className="pcard-grid catpage-grid" data-testid="catalog">
        {items.map((p) => <ProductCard key={p.id} p={p} onOpen={openProduct} />)}
      </div>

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

export default function CategoryPage() {
  return (
    <Suspense>
      <CategoryView />
    </Suspense>
  );
}
