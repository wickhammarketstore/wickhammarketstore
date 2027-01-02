"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatMoney, productImage } from "@/lib/format";
import type { Product } from "@/lib/types";
import { Spinner } from "@/components/Guards";
import { PRODUCT_COLUMNS, isOnOffer, priceOf } from "@/lib/offers";
import { importPhotoLink, uploadProductPhoto } from "@/lib/upload";
import { GroceryIcon, iconForCategory } from "@/components/GroceryIcons";

/** Products with no category, as a tile of their own. */
const NONE = "No category";
const TINTS = ["green", "pink", "yellow", "blue", "sand"] as const;

type Draft = {
  id?: string;
  name: string;
  price: string;
  category: string;
  description: string;
  image_url: string;
  in_stock: boolean;
  sku: string;
  age_restricted: boolean;
  best_seller: boolean;
};

const EMPTY: Draft = { name: "", price: "", category: "", description: "", image_url: "", in_stock: true, sku: "", age_restricted: false, best_seller: false };

function ProductForm({
  initial,
  categories,
  onClose,
  onSaved,
}: {
  initial: Draft;
  categories: string[];
  onClose: () => void;
  /** Called with the saved product's category, so the list can show it. */
  onSaved: (category: string) => void;
}) {
  const [d, setD] = useState<Draft>(initial);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : d.image_url || null), [file, d.image_url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const price = Number(d.price);
    if (!d.name.trim()) return setError("Name is required.");
    if (!Number.isFinite(price) || price < 0) return setError("Enter a valid price.");
    setBusy(true);
    setError(null);

    let image_url = d.image_url.trim() || null;
    if (image_url && !file && image_url !== initial.image_url) {
      try {
        // A pasted link: checked and copied into the shop's own photo store, so it can't break later.
        image_url = await importPhotoLink(image_url, d.sku.trim() || undefined);
      } catch (err) {
        setBusy(false);
        return setError((err as Error).message);
      }
    }
    if (file) {
      try {
        // Cloudinary (named after the product code, so a new photo replaces the old one)
        image_url = await uploadProductPhoto(file, d.sku.trim() || undefined);
      } catch (err) {
        setBusy(false);
        return setError(`Image upload failed: ${(err as Error).message}`);
      }
    }

    const row = {
      name: d.name.trim(),
      price: Math.round(price * 100) / 100,
      category: d.category.trim() || null,
      description: d.description.trim() || null,
      image_url,
      in_stock: d.in_stock,
      sku: d.sku.trim() || null,
      age_restricted: d.age_restricted,
      best_seller: d.best_seller,
    };
    const { error } = d.id
      ? await supabase.from("products").update(row).eq("id", d.id)
      : await supabase.from("products").insert(row);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    onSaved(row.category ?? NONE);
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" role="dialog" aria-modal="true" aria-labelledby="pf-title">
        <h2 id="pf-title">{d.id ? "Edit product" : "Add product"}</h2>
        <form onSubmit={onSubmit} className="form-grid">
          <div className="field full">
            <label htmlFor="pf-name">Name</label>
            <input id="pf-name" required value={d.name} onChange={(e) => set("name", e.target.value)} autoFocus />
          </div>
          <div className="field">
            <label htmlFor="pf-price">Price</label>
            <input
              id="pf-price"
              required
              inputMode="decimal"
              type="number"
              min="0"
              step="0.01"
              value={d.price}
              onChange={(e) => set("price", e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pf-cat">Category</label>
            <select id="pf-cat" value={d.category} onChange={(e) => set("category", e.target.value)}>
              <option value="">— None —</option>
              {[...new Set([...categories, ...(d.category ? [d.category] : [])])].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="pf-sku">Product code</label>
            <input id="pf-sku" value={d.sku} onChange={(e) => set("sku", e.target.value)} placeholder="e.g. Booker code" />
          </div>
          <div className="field" style={{ alignSelf: "end" }}>
            <label className="switch">
              <input type="checkbox" checked={d.age_restricted} onChange={(e) => set("age_restricted", e.target.checked)} />
              <span className="track" />
              18+ (ID at collection)
            </label>
          </div>
          <div className="field full">
            <label htmlFor="pf-desc">Description</label>
            <textarea id="pf-desc" value={d.description} onChange={(e) => set("description", e.target.value)} />
          </div>
          <div className="field full">
            <label htmlFor="pf-img">Image</label>
            <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
              {preview ? (
                <img
                  key={preview}
                  src={preview}
                  alt=""
                  className="thumb"
                  style={{ width: 72, height: 72 }}
                  onError={(e) => {
                    e.currentTarget.style.visibility = "hidden";
                  }}
                />
              ) : null}
              <div style={{ flex: 1 }}>
                <input id="pf-img" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <div className="hint">Upload a photo (max 5 MB), or paste a picture's own address (press and hold the picture, then "Copy image address"). Google share links won't work.</div>
                <input
                  type="url"
                  placeholder="https://…"
                  value={d.image_url}
                  onChange={(e) => set("image_url", e.target.value)}
                  disabled={!!file}
                  aria-label="Image URL"
                  style={{ marginTop: "0.35rem" }}
                />
              </div>
            </div>
          </div>
          <div className="field full">
            <label className="switch">
              <input type="checkbox" checked={d.best_seller} onChange={(e) => set("best_seller", e.target.checked)} />
              <span className="track" />
              ★ Pin to Best sellers
            </label>
          </div>
          <div className="field full">
            <label className="switch">
              <input type="checkbox" checked={d.in_stock} onChange={(e) => set("in_stock", e.target.checked)} />
              <span className="track" />
              {d.in_stock ? "In stock — shown to customers" : "Out of stock — hidden from customers"}
            </label>
          </div>
          {error ? <div className="notice error full">{error}</div> : null}
          <div className="row spread full">
            <button type="button" className="btn secondary" onClick={onClose}>Cancel</button>
            <button className="btn" disabled={busy}>{busy ? "Saving…" : d.id ? "Save changes" : "Add product"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminProducts() {
  usePageTitle("Products");
  const { store } = useStore();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [query, setQuery] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "in" | "out" | "best" | "offer">("all");
  const [pending, setPending] = useState<Set<string>>(new Set());
  /** Category being looked at; null shows the category tiles. */
  const [cat, setCat] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("products")
      .select(PRODUCT_COLUMNS)
      .order("category", { ascending: true })
      .order("name", { ascending: true });
    if (error) setError(errorMessage(error));
    else {
      setError(null);
      setProducts(data as unknown as Product[]);
    }
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel("admin-products")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  async function toggleStock(p: Product) {
    const next = !p.in_stock;
    setPending((s) => new Set(s).add(p.id));
    setProducts((list) => list?.map((x) => (x.id === p.id ? { ...x, in_stock: next } : x)) ?? null);
    const { error } = await supabase.from("products").update({ in_stock: next }).eq("id", p.id);
    setPending((s) => {
      const n = new Set(s);
      n.delete(p.id);
      return n;
    });
    if (error) {
      setError(errorMessage(error));
      load();
    }
  }

  async function toggleBest(p: Product) {
    const next = !p.best_seller;
    setProducts((list) => list?.map((x) => (x.id === p.id ? { ...x, best_seller: next } : x)) ?? null);
    const { error } = await supabase.from("products").update({ best_seller: next }).eq("id", p.id);
    if (error) {
      setError(errorMessage(error));
      load();
    }
  }

  const categories = store?.categories ?? [];
  const q = query.trim().toLowerCase();
  const inCat = (p: Product) => cat === null || (p.category ?? NONE) === cat;
  const shown = (products ?? []).filter(
    (p) =>
      inCat(p) &&
      (stockFilter === "all" ||
        (stockFilter === "best" ? p.best_seller : stockFilter === "offer" ? isOnOffer(p) : (stockFilter === "in") === p.in_stock)) &&
      (!q || p.name.toLowerCase().includes(q) || (p.category ?? "").toLowerCase().includes(q) || (p.sku ?? "").includes(q)),
  );
  const outCount = (products ?? []).filter((p) => !p.in_stock).length;
  // Category tiles: the store's order first, then any others, then products without a category.
  const tiles = useMemo(() => {
    const stats = new Map<string, { total: number; out: number }>();
    for (const p of products ?? []) {
      const c = p.category ?? NONE;
      const t = stats.get(c) ?? { total: 0, out: 0 };
      t.total++; if (!p.in_stock) t.out++;
      stats.set(c, t);
    }
    const order = [...categories.filter((c) => stats.has(c)), ...[...stats.keys()].filter((c) => !categories.includes(c) && c !== NONE).sort(), ...(stats.has(NONE) ? [NONE] : [])];
    return order.map((c) => ({ name: c, ...stats.get(c)! }));
  }, [products, categories]);
  const showTiles = cat === null && !q && stockFilter === "all";

  return (
    <div>
      <div className="row spread" style={{ marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>Products</h1>
        <button className="btn" onClick={() => setEditing({ ...EMPTY })}>+ Add product</button>
      </div>
      <div className="toolbar">
        <input type="search" placeholder="Search products" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search products" />
        <div className="chips">
          {(["all", "in", "out", "best", "offer"] as const).map((f) => (
            <button key={f} className={`chip ${stockFilter === f ? "active" : ""}`} onClick={() => setStockFilter(f)}>
              {f === "all" ? "All" : f === "in" ? "In stock" : f === "out" ? `Out of stock (${outCount})`
                : f === "best" ? `★ Best sellers (${(products ?? []).filter((p) => p.best_seller).length})`
                : `On offer (${(products ?? []).filter(isOnOffer).length})`}
            </button>
          ))}
        </div>
      </div>
      {error ? <div className="notice error" style={{ marginBottom: "1rem" }}>{error}</div> : null}
      {products === null && !error ? <Spinner /> : null}
      {products && products.length === 0 ? (
        <div className="empty muted">No products yet. Add your first one.</div>
      ) : null}
      {cat !== null ? (
        <div className="admin-cat-head">
          <button className="link-button" onClick={() => setCat(null)}>← All categories</button>
          <h2>{cat} <span className="muted">({(products ?? []).filter(inCat).length})</span></h2>
        </div>
      ) : null}
      {products && products.length > 0 && showTiles ? (
        <div className="cat-cards admin-cat-tiles" data-testid="admin-categories">
          {tiles.map((t, k) => (
            <button key={t.name} type="button" className={`cat-card tint-${TINTS[k % TINTS.length]}`} onClick={() => { setCat(t.name); window.scrollTo({ top: 0 }); }}>
              <span className="cc-top">
                <GroceryIcon name={iconForCategory(t.name)} size={40} className="cc-icon" />
                <span className="cc-go" aria-hidden="true">→</span>
              </span>
              <span className="cc-name">{t.name}</span>
              <span className="cc-note">{t.total} product{t.total === 1 ? "" : "s"}</span>
              {t.out ? <span className="cc-count">{t.out} out of stock</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {products && products.length > 0 && !showTiles ? (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="lines" data-testid="admin-products">
            <thead>
              <tr>
                <th className="hide-sm" style={{ width: 64, paddingLeft: "1rem" }}></th>
                <th>Product</th>
                <th className="hide-sm">Category</th>
                <th className="num">Price</th>
                <th>Stock</th>
                <th title="Pinned to Best sellers">Best</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className={p.in_stock ? "" : "dim"} data-product-id={p.id}>
                  <td className="hide-sm" style={{ paddingLeft: "1rem" }}>
                    {p.image_url ? <img className="thumb" src={productImage(p.image_url, 120)} alt="" /> : <span className="thumb" />}
                  </td>
                  <td>
                    <strong>{p.name}</strong>{" "}
                    {p.age_restricted ? <span className="age-badge">18+</span> : null}
                    {p.sku ? <div className="muted small">Code {p.sku}</div> : null}
                    {p.description ? <div className="muted small">{p.description}</div> : null}
                  </td>
                  <td className="hide-sm">{p.category ?? "—"}</td>
                  <td className="num">
                    {isOnOffer(p) ? (
                      <><s className="was-price">{formatMoney(store, p.price)}</s><br /><strong className="now-price">{formatMoney(store, priceOf(p))}</strong></>
                    ) : formatMoney(store, p.price)}
                  </td>
                  <td>
                    <label className="switch">
                      <input
                        type="checkbox"
                        checked={p.in_stock}
                        disabled={pending.has(p.id)}
                        onChange={() => toggleStock(p)}
                        aria-label={`${p.name} in stock`}
                      />
                      <span className="track" />
                      {p.in_stock ? "In stock" : "Out of stock"}
                    </label>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`star-toggle ${p.best_seller ? "on" : ""}`}
                      aria-pressed={p.best_seller}
                      aria-label={`${p.best_seller ? "Unpin" : "Pin"} ${p.name} ${p.best_seller ? "from" : "to"} Best sellers`}
                      onClick={() => toggleBest(p)}
                    >★</button>
                  </td>
                  <td className="num" style={{ paddingRight: "1rem" }}>
                    <button
                      className="btn secondary small"
                      onClick={() =>
                        setEditing({
                          id: p.id,
                          name: p.name,
                          price: String(p.price),
                          category: p.category ?? "",
                          description: p.description ?? "",
                          image_url: p.image_url ?? "",
                          in_stock: p.in_stock,
                          sku: p.sku ?? "",
                          age_restricted: p.age_restricted,
                          best_seller: p.best_seller,
                        })
                      }
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {editing ? (
        <ProductForm
          initial={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(c) => {
            setEditing(null);
            setCat(c);
            load();
          }}
        />
      ) : null}
    </div>
  );
}
