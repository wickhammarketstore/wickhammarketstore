"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { syncWithCatalog, useCart } from "./cart";
import type { Product } from "./types";
import { PRODUCT_COLUMNS } from "./offers";

async function fetchProducts(ids: string[]): Promise<Product[] | null> {
  const { data, error } = await supabase.from("products").select(PRODUCT_COLUMNS).in("id", ids);
  return error ? null : (data as Product[]);
}

/** Validates the basket against live stock/prices once the page opens. */
export function useSyncedCart() {
  const cart = useCart();
  const [removed, setRemoved] = useState<string[]>([]);
  const [synced, setSynced] = useState(false);
  const ran = useRef(false);

  const resync = async () => {
    const result = await syncWithCatalog(cart.lines, fetchProducts);
    if (result) {
      if (result.changed) cart.replace(result.lines);
      if (result.removed.length) setRemoved((r) => [...new Set([...r, ...result.removed])]);
    }
    setSynced(true);
  };

  useEffect(() => {
    if (!cart.ready || ran.current) return;
    ran.current = true;
    resync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.ready]);

  return { ...cart, removed, synced, resync };
}
