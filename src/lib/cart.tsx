"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Product } from "./types";
import { priceOf } from "./offers";

export interface CartLine {
  product_id: string;
  name: string;
  price: number;
  image_url: string | null;
  quantity: number;
  age_restricted?: boolean;
  /** Full price, when an offer brings the price down */
  was_price?: number | null;
}

interface CartState {
  lines: CartLine[];
  count: number;
  subtotal: number;
  ready: boolean;
  add: (p: Product, qty?: number) => void;
  setQuantity: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  replace: (lines: CartLine[]) => void;
  clear: () => void;
}

const KEY = "cnc-cart-v1";
export const MAX_QTY = 99;
const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setLines(JSON.parse(raw));
    } catch {
      /* ignore corrupt cart */
    }
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        try {
          setLines(e.newValue ? JSON.parse(e.newValue) : []);
        } catch {
          setLines([]);
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(KEY, JSON.stringify(lines));
  }, [lines, ready]);

  const add = useCallback((p: Product, qty = 1) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.product_id === p.id);
      if (existing) {
        return prev.map((l) =>
          l.product_id === p.id ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + qty) } : l,
        );
      }
      return [...prev, { product_id: p.id, name: p.name, price: priceOf(p), was_price: priceOf(p) < Number(p.price) ? Number(p.price) : null, image_url: p.image_url, quantity: qty, age_restricted: p.age_restricted }];
    });
  }, []);

  const setQuantity = useCallback((productId: string, qty: number) => {
    setLines((prev) =>
      qty <= 0
        ? prev.filter((l) => l.product_id !== productId)
        : prev.map((l) => (l.product_id === productId ? { ...l, quantity: Math.min(MAX_QTY, qty) } : l)),
    );
  }, []);

  const remove = useCallback((productId: string) => {
    setLines((prev) => prev.filter((l) => l.product_id !== productId));
  }, []);

  const value = useMemo<CartState>(
    () => ({
      lines,
      ready,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      subtotal: lines.reduce((n, l) => n + l.quantity * l.price, 0),
      add,
      setQuantity,
      remove,
      replace: setLines,
      clear: () => setLines([]),
    }),
    [lines, ready, add, setQuantity, remove],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}

/**
 * Re-check basket lines against the live catalog: drops items that went out of stock
 * (or were removed) and refreshes names/prices. Returns the names of dropped items.
 */
export async function syncWithCatalog(
  lines: CartLine[],
  fetchProducts: (ids: string[]) => Promise<Product[] | null>,
): Promise<{ lines: CartLine[]; removed: string[]; changed: boolean } | null> {
  if (lines.length === 0) return { lines, removed: [], changed: false };
  const products = await fetchProducts(lines.map((l) => l.product_id));
  if (!products) return null;
  const byId = new Map(products.map((p) => [p.id, p]));
  const removed: string[] = [];
  let changed = false;
  const next: CartLine[] = [];
  for (const l of lines) {
    const p = byId.get(l.product_id);
    if (!p || !p.in_stock) {
      removed.push(l.name);
      changed = true;
      continue;
    }
    const price = priceOf(p);
    const was_price = price < Number(p.price) ? Number(p.price) : null;
    if (price !== l.price || was_price !== (l.was_price ?? null) || p.name !== l.name || p.image_url !== l.image_url || p.age_restricted !== l.age_restricted) changed = true;
    next.push({ ...l, name: p.name, price, was_price, image_url: p.image_url, age_restricted: p.age_restricted });
  }
  return { lines: next, removed, changed };
}
