"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Offer, Product } from "@/lib/types";
import { offerBadge } from "@/lib/offers";
import { Spinner } from "@/components/Guards";
import { OfferCards } from "@/components/Offers";

/** Tobacco and nicotine may not be promoted or discounted (the database enforces this too). */
const NO_PROMO = /tobacco|cigar|vape|nicotine/i;
const SWATCHES = ["#fde3d3", "#f6ecd9", "#e2f1e1", "#e4ecf7", "#fde8ef", "#efe3ea", "#fff1c9", "#6b1626"];

type Draft = {
  id?: string;
  title: string;
  subtitle: string;
  percent_off: string;
  badge: string;
  scope: "category" | "products";
  category: string;
  product_ids: string[];
  colour: string;
  starts_at: string;
  ends_at: string;
  active: boolean;
  sort: string;
};

/** ISO -> value for <input type="datetime-local"> in the browser's time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function nextSunday(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  d.setHours(21, 0, 0, 0);
  return toLocalInput(d.toISOString());
}

const EMPTY = (): Draft => ({
  title: "", subtitle: "", percent_off: "10", badge: "", scope: "category", category: "", product_ids: [],
  colour: SWATCHES[0], starts_at: toLocalInput(new Date().toISOString()), ends_at: nextSunday(), active: true, sort: "0",
});

function status(o: Offer): { label: string; tone: string } {
  const now = Date.now();
  if (!o.active) return { label: "Paused", tone: "muted" };
  if (new Date(o.starts_at).getTime() > now) return { label: "Scheduled", tone: "info" };
  if (o.ends_at && new Date(o.ends_at).getTime() <= now) return { label: "Ended", tone: "muted" };
  return { label: "Live", tone: "live" };
}

function draftToOffer(d: Draft): Offer {
  return {
    id: d.id ?? "preview", title: d.title || "Offer title", subtitle: d.subtitle || null, badge: d.badge || null,
    percent_off: d.percent_off ? Number(d.percent_off) : null, category: d.scope === "category" ? d.category || null : null,
    product_ids: d.scope === "products" ? d.product_ids : [], colour: d.colour || null,
    starts_at: d.starts_at ? new Date(d.starts_at).toISOString() : new Date().toISOString(),
    ends_at: d.ends_at ? new Date(d.ends_at).toISOString() : null, active: d.active, sort: Number(d.sort) || 0,
  };
}

function OfferForm({ initial, categories, products, onClose, onSaved }: {
  initial: Draft; categories: string[]; products: Product[]; onClose: () => void; onSaved: () => void;
}) {
  const { store } = useStore();
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const eligible = useMemo(() => products.filter((p) => !NO_PROMO.test(p.category ?? "")), [products]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const q = search.trim().toLowerCase();
  const matches = q ? eligible.filter((p) => p.name.toLowerCase().includes(q) && !d.product_ids.includes(p.id)).slice(0, 8) : [];
  const covered = d.scope === "category" ? eligible.filter((p) => p.category === d.category).length : d.product_ids.length;
  const pct = Number(d.percent_off);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!d.title.trim()) return setError("Give the offer a title.");
    if (d.percent_off && (!Number.isFinite(pct) || pct <= 0 || pct > 90)) return setError("Percentage off must be between 1 and 90.");
    if (d.percent_off && d.scope === "category" && !d.category) return setError("Choose the category the offer applies to.");
    if (d.percent_off && d.scope === "products" && !d.product_ids.length) return setError("Pick at least one product.");
    if (d.ends_at && d.starts_at && new Date(d.ends_at) <= new Date(d.starts_at)) return setError("The end must be after the start.");
    setBusy(true);
    setError(null);
    const o = draftToOffer(d);
    const row = {
      title: d.title.trim(), subtitle: d.subtitle.trim() || null, badge: d.badge.trim() || null,
      percent_off: d.percent_off ? Math.round(pct * 100) / 100 : null,
      category: o.category, product_ids: o.product_ids, colour: d.colour || null,
      starts_at: o.starts_at, ends_at: o.ends_at, active: d.active, sort: Number(d.sort) || 0,
    };
    const { error } = d.id ? await supabase.from("offers").update(row).eq("id", d.id) : await supabase.from("offers").insert(row);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved();
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal offer-modal" role="dialog" aria-modal="true" aria-labelledby="of-title">
        <h2 id="of-title">{d.id ? "Edit offer" : "New offer"}</h2>
        <div className="offer-preview" aria-label="Preview">
          <OfferCards offers={[draftToOffer(d)]} onPick={() => {}} />
        </div>
        <form onSubmit={onSubmit} className="form-grid">
          <div className="field full">
            <label htmlFor="of-name">Title</label>
            <input id="of-name" required maxLength={80} value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Weekend treats" autoFocus />
          </div>
          <div className="field full">
            <label htmlFor="of-sub">Short description</label>
            <input id="of-sub" maxLength={160} value={d.subtitle} onChange={(e) => set("subtitle", e.target.value)} placeholder="e.g. Chocolate and sweets for nights in" />
          </div>
          <div className="field">
            <label htmlFor="of-pct">Percentage off</label>
            <input id="of-pct" type="number" inputMode="decimal" min="1" max="90" step="1" value={d.percent_off} onChange={(e) => set("percent_off", e.target.value)} />
            <div className="hint">Leave empty for a banner with no price change.</div>
          </div>
          <div className="field">
            <label htmlFor="of-badge">Badge text (optional)</label>
            <input id="of-badge" maxLength={24} value={d.badge} onChange={(e) => set("badge", e.target.value)} placeholder={d.percent_off ? `${Number(d.percent_off)}% OFF` : "e.g. NEW IN"} />
          </div>
          <div className="field full">
            <span className="label">Applies to</span>
            <div className="chips">
              <button type="button" className={`chip ${d.scope === "category" ? "active" : ""}`} onClick={() => set("scope", "category")}>A whole category</button>
              <button type="button" className={`chip ${d.scope === "products" ? "active" : ""}`} onClick={() => set("scope", "products")}>Chosen products</button>
            </div>
          </div>
          {d.scope === "category" ? (
            <div className="field full">
              <label htmlFor="of-cat">Category</label>
              <select id="of-cat" value={d.category} onChange={(e) => set("category", e.target.value)}>
                <option value="">— Choose —</option>
                {categories.filter((c) => !NO_PROMO.test(c)).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          ) : (
            <div className="field full">
              <label htmlFor="of-find">Products</label>
              <input id="of-find" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products to add" />
              {matches.length ? (
                <ul className="pick-list">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => { set("product_ids", [...d.product_ids, p.id]); setSearch(""); }}>
                        + {p.name} <span className="muted">{formatMoney(store, p.price)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="picked">
                {d.product_ids.map((id) => (
                  <span key={id} className="picked-chip">
                    {byId.get(id)?.name ?? "Removed product"}
                    <button type="button" aria-label={`Remove ${byId.get(id)?.name ?? "product"}`} onClick={() => set("product_ids", d.product_ids.filter((x) => x !== id))}>×</button>
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="field full">
            <span className="label">Colour</span>
            <div className="swatches">
              {SWATCHES.map((c) => (
                <button key={c} type="button" className={`swatch ${d.colour === c ? "on" : ""}`} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={d.colour === c} onClick={() => set("colour", c)} />
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="of-start">Starts</label>
            <input id="of-start" type="datetime-local" value={d.starts_at} onChange={(e) => set("starts_at", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="of-end">Ends (optional)</label>
            <input id="of-end" type="datetime-local" value={d.ends_at} onChange={(e) => set("ends_at", e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="of-sort">Order on the page</label>
            <input id="of-sort" type="number" step="1" value={d.sort} onChange={(e) => set("sort", e.target.value)} />
            <div className="hint">Lower numbers show first.</div>
          </div>
          <div className="field" style={{ alignSelf: "center" }}>
            <label className="switch">
              <input type="checkbox" checked={d.active} onChange={(e) => set("active", e.target.checked)} />
              <span className="track" />
              {d.active ? "On" : "Paused"}
            </label>
          </div>
          {d.percent_off ? (
            <p className="hint full">
              {covered} product{covered === 1 ? "" : "s"} will show {Number(d.percent_off) || 0}% off. Tobacco and vapes are never discounted.
            </p>
          ) : null}
          {error ? <div className="notice error full">{error}</div> : null}
          <div className="row spread full">
            <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
            <button className="btn" disabled={busy}>{busy ? "Saving…" : d.id ? "Save changes" : "Create offer"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminOffers() {
  usePageTitle("Offers");
  const { store } = useStore();
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);

  const load = useCallback(async () => {
    const [o, p] = await Promise.all([
      supabase.from("offers").select("*").order("sort").order("created_at", { ascending: false }),
      supabase.from("products").select("id, name, price, category, in_stock").order("name"),
    ]);
    if (o.error) setError(errorMessage(o.error));
    else {
      setError(null);
      setOffers(o.data as Offer[]);
    }
    if (p.data) setProducts(p.data as Product[]);
  }, []);

  useEffect(() => {
    load();
    const ch = supabase
      .channel("admin-offers")
      .on("postgres_changes", { event: "*", schema: "public", table: "offers" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  async function toggle(o: Offer) {
    setOffers((l) => l?.map((x) => (x.id === o.id ? { ...x, active: !o.active } : x)) ?? null);
    const { error } = await supabase.from("offers").update({ active: !o.active }).eq("id", o.id);
    if (error) { setError(errorMessage(error)); load(); }
  }

  async function remove(o: Offer) {
    if (!window.confirm(`Delete the offer “${o.title}”?`)) return;
    const { error } = await supabase.from("offers").delete().eq("id", o.id);
    if (error) setError(errorMessage(error));
    load();
  }

  const edit = (o: Offer) =>
    setEditing({
      id: o.id, title: o.title, subtitle: o.subtitle ?? "", percent_off: o.percent_off == null ? "" : String(Number(o.percent_off)),
      badge: o.badge ?? "", scope: o.product_ids.length ? "products" : "category", category: o.category ?? "", product_ids: o.product_ids,
      colour: o.colour ?? SWATCHES[0], starts_at: toLocalInput(o.starts_at), ends_at: toLocalInput(o.ends_at), active: o.active, sort: String(o.sort),
    });

  return (
    <div>
      <div className="row spread" style={{ marginBottom: "1rem" }}>
        <div>
          <h1 style={{ margin: 0 }}>Offers</h1>
          <p className="muted" style={{ margin: "0.2rem 0 0" }}>Discounts show in the shop and on the home page straight away, and orders are charged the offer price.</p>
        </div>
        <button className="btn" onClick={() => setEditing(EMPTY())}>+ New offer</button>
      </div>
      {error ? <div className="notice error" style={{ marginBottom: "1rem" }}>{error}</div> : null}
      {offers === null && !error ? <Spinner /> : null}
      {offers && offers.length === 0 ? <div className="empty muted">No offers yet. Create one to show it in the shop.</div> : null}
      {offers && offers.length ? (
        <div className="admin-offers" data-testid="admin-offers">
          {offers.map((o) => {
            const st = status(o);
            const scope = o.product_ids.length ? `${o.product_ids.length} product${o.product_ids.length === 1 ? "" : "s"}` : o.category ?? "Banner only";
            return (
              <article key={o.id} className={`card admin-offer ${o.active ? "" : "dim"}`}>
                <span className="admin-offer-badge" style={{ background: o.colour ?? "#fde3d3" }}>{offerBadge(o)}</span>
                <div className="admin-offer-main">
                  <strong>{o.title}</strong> <span className={`status-pill ${st.tone}`}>{st.label}</span>
                  <div className="muted small">{scope}{o.subtitle ? ` · ${o.subtitle}` : ""}</div>
                  <div className="muted small">
                    From {formatDateTime(store, o.starts_at)}{o.ends_at ? ` to ${formatDateTime(store, o.ends_at)}` : " · no end date"}
                  </div>
                </div>
                <div className="row admin-offer-actions">
                  <label className="switch">
                    <input type="checkbox" checked={o.active} onChange={() => toggle(o)} aria-label={`${o.title} on`} />
                    <span className="track" />
                  </label>
                  <button className="btn secondary small" onClick={() => edit(o)}>Edit</button>
                  <button className="btn secondary small" onClick={() => remove(o)} aria-label={`Delete ${o.title}`}>Delete</button>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
      {editing ? (
        <OfferForm
          initial={editing}
          categories={store?.categories ?? []}
          products={products}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      ) : null}
    </div>
  );
}
