"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, supabaseConfigured, errorMessage } from "./supabase";
import { cloudinaryImage, readableInk } from "./format";
import type { Store } from "./types";

interface StoreState {
  store: Store | null;
  loading: boolean;
  error: string | null;
  /** Active design (store choice or ?design= preview) */
  design?: Store["design"];
}

const StoreContext = createContext<StoreState>({ store: null, loading: true, error: null });

/** Loads the single store-configuration row and applies its branding to the page. */
export function StoreConfigProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>({ store: null, loading: true, error: null });
  const [design, setDesign] = useState<Store["design"]>();

  useEffect(() => {
    if (!supabaseConfigured) {
      setState({ store: null, loading: false, error: "This site is not configured yet (missing Supabase settings)." });
      return;
    }
    let cancelled = false;
    supabase
      .from("stores")
      .select("*")
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setState({ store: null, loading: false, error: errorMessage(error) });
        else if (!data) setState({ store: null, loading: false, error: "Store configuration row is missing." });
        else setState({ store: data as Store, loading: false, error: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const s = state.store;
    if (!s) return;
    const root = document.documentElement;
    root.style.setProperty("--brand", s.theme_color);
    root.style.setProperty("--brand-ink", readableInk(s.theme_color));
    root.style.setProperty("--accent", s.accent_color);
    root.style.setProperty("--accent-ink", readableInk(s.accent_color));
    root.style.setProperty("--bg", s.background_color);
    if (s.textures?.paper) root.style.setProperty("--tex-paper", `url("${cloudinaryImage(s.textures.paper, { width: 1800 })}")`);
    if (s.textures?.waves) root.style.setProperty("--tex-waves", `url("${cloudinaryImage(s.textures.waves, { width: 1600 })}")`);
    // Design: the store's choice, or a preview override from ?design=... (kept for the tab session).
    const DESIGNS = ["heritage", "fresh"];
    const fromUrl = new URLSearchParams(window.location.search).get("design");
    if (fromUrl && DESIGNS.includes(fromUrl)) sessionStorage.setItem("design-preview", fromUrl);
    if (fromUrl === "reset") sessionStorage.removeItem("design-preview");
    const preview = sessionStorage.getItem("design-preview");
    const active = (preview && DESIGNS.includes(preview) ? preview : s.design || "heritage") as Store["design"];
    root.dataset.design = active;
    setDesign(active);
    if (s.icon_url) {
      root.style.setProperty("--watermark", `url("${cloudinaryImage(s.icon_url, { width: 700 })}")`);
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = cloudinaryImage(s.icon_url, { width: 64 });
    }
    root.lang = s.locale.split("-")[0] || "en";
  }, [state.store]);

  return <StoreContext.Provider value={{ ...state, design }}>{children}</StoreContext.Provider>;
}

export function useStore() {
  return useContext(StoreContext);
}

/** Sets the browser tab title as "<page> · <store name>". */
export function usePageTitle(page?: string) {
  const { store } = useStore();
  useEffect(() => {
    if (!store) return;
    document.title = page ? `${page} · ${store.name}` : store.name;
  }, [store, page]);
}
