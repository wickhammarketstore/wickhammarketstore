"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Offer, Product } from "./types";

/** Columns to select for products so the database-computed offer price comes along. */
export const PRODUCT_COLUMNS = "*, sale_price";

/** What the customer pays: the database's sale price when an offer applies. */
export function priceOf(p: Pick<Product, "price" | "sale_price">): number {
  const full = Number(p.price);
  const sale = p.sale_price == null ? full : Number(p.sale_price);
  return sale < full ? sale : full;
}

export function isOnOffer(p: Pick<Product, "price" | "sale_price">): boolean {
  return priceOf(p) < Number(p.price);
}

/** Whole-number saving, e.g. 20 for 20% off. */
export function percentSaved(p: Pick<Product, "price" | "sale_price">): number {
  const full = Number(p.price);
  return full > 0 ? Math.round((1 - priceOf(p) / full) * 100) : 0;
}

export function offerBadge(o: Offer): string {
  return o.badge?.trim() || (o.percent_off ? `${Number(o.percent_off)}% OFF` : "OFFER");
}

/** "Ends Sun 14 Dec" / "Ends today" / null for open-ended offers. */
export function offerEnds(o: Offer, locale?: string): string | null {
  if (!o.ends_at) return null;
  const end = new Date(o.ends_at);
  const today = new Date();
  if (end.toDateString() === today.toDateString()) return "Ends today";
  try {
    return "Ends " + new Intl.DateTimeFormat(locale || undefined, { weekday: "short", day: "numeric", month: "short" }).format(end);
  } catch {
    return "Ends " + end.toDateString();
  }
}

/** Does this offer cover the product? (Same rule as the database's sale_price.) */
export function offerCovers(o: Offer, p: Product): boolean {
  return o.product_ids.length ? o.product_ids.includes(p.id) : !!o.category && o.category === p.category;
}

/** Live offers (RLS returns only live ones to customers), kept fresh in realtime. */
export function useOffers() {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const load = useCallback(async () => {
    const now = new Date().toISOString();
    const { data } = await supabase
      .from("offers")
      .select("*")
      .eq("active", true)
      .lte("starts_at", now)
      .or(`ends_at.is.null,ends_at.gt.${now}`)
      .order("sort")
      .order("created_at", { ascending: false });
    setOffers((data as Offer[]) ?? []);
  }, []);
  useEffect(() => {
    load();
    const ch = supabase
      .channel(`offers-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "offers" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);
  return { offers, reload: load };
}

/** Ranked best-seller ids: pinned by staff first, then by recent sales. */
export async function fetchBestSellerIds(limit = 12): Promise<string[]> {
  const { data } = await supabase.rpc("best_sellers", { p_limit: limit });
  return ((data as { product_id: string }[] | null) ?? []).map((r) => r.product_id);
}
