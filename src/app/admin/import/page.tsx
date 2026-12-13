"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatMoney } from "@/lib/format";
import {
  AGE_RESTRICTED, brandCategories, pdfToText, sellingPrice, suggestCategory, suggestName, uniqueProducts,
  type InvoiceLine,
} from "@/lib/booker-invoice";
import { readInvoice, similarProduct, tableCategory, tableName, type SupplierInvoice } from "@/lib/supplier-invoice";

type Existing = { id: string; sku: string | null; name: string; category: string | null; price: number; other_codes: string[] | null };
type Row = {
  code: string; line: InvoiceLine; invoiceDate: string; supplier: string; kind: SupplierInvoice["kind"];
  existing: Existing | null;
  /** Not the same code, but a product with nearly the same name: probably a duplicate */
  similar: Existing | null;
  name: string; category: string; price: string; include: boolean;
};
type Loaded = { file: string; inv: SupplierInvoice };

async function readPdf(file: File): Promise<SupplierInvoice> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return readInvoice(await pdfToText(await file.arrayBuffer(), pdfjs));
}

export default function ImportInvoices() {
  usePageTitle("Import invoice");
  const { store } = useStore();
  const [existing, setExisting] = useState<Existing[] | null>(null);
  const [loaded, setLoaded] = useState<Loaded[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [showSame, setShowSame] = useState(false);

  const loadExisting = useCallback(async () => {
    const all: Existing[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("products").select("id, sku, name, category, price, other_codes").range(from, from + 999);
      if (error) { setError(errorMessage(error)); return; }
      all.push(...(data as Existing[]));
      if (!data || data.length < 1000) break;
    }
    setExisting(all);
  }, []);
  useEffect(() => { loadExisting(); }, [loadExisting]);

  // match the product's own code and any other codes it is known by (re-coded packs, other branches)
  const bySku = useMemo(() => {
    const m = new Map<string, Existing>();
    for (const p of existing ?? []) { if (p.sku) m.set(p.sku, p); for (const c of p.other_codes ?? []) if (!m.has(c)) m.set(c, p); }
    return m;
  }, [existing]);
  const brands = useMemo(() => brandCategories(existing ?? []), [existing]);

  /** Rebuild the review table from every invoice loaded (latest invoice wins for a code). */
  const buildRows = useCallback((list: Loaded[]) => {
    const latest = new Map<string, { line: InvoiceLine; date: string; inv: SupplierInvoice }>();
    for (const { inv } of [...list].sort((a, b) => (a.inv.date ?? "").localeCompare(b.inv.date ?? ""))) {
      for (const l of uniqueProducts(inv.lines)) latest.set(l.code, { line: l, date: inv.date ?? "", inv });
    }
    setRows([...latest.values()].map(({ line, date, inv }) => {
      const ex = bySku.get(line.code) ?? null;
      const table = inv.kind === "table";
      const category = ex?.category ?? (table ? tableCategory(line, brands) : suggestCategory(line, brands));
      const price = sellingPrice(line, category);
      const name = ex?.name ?? (table ? tableName(line) : suggestName(line));
      return {
        code: line.code, line, invoiceDate: date, supplier: inv.supplier, kind: inv.kind, existing: ex,
        similar: ex ? null : similarProduct(name, existing ?? []),
        name, category, price: price === null ? "" : price.toFixed(2),
        include: price !== null && (!ex || Math.abs(Number(ex.price) - price) >= 0.005),
      };
    }).sort((a, b) => Number(!!a.existing) - Number(!!b.existing) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
  }, [bySku, brands, existing]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null); setDone(null);
    const next = [...loaded];
    for (const f of [...files]) {
      setBusy(`Reading ${f.name}…`);
      try {
        const inv = await readPdf(f);
        if (!inv.lines.length) { setError(`${f.name}: no product lines found. Is it a supplier invoice PDF (not a scan or photo)?`); continue; }
        if (next.some((x) => x.inv.number && x.inv.number === inv.number && x.inv.supplier === inv.supplier)) continue;
        next.push({ file: f.name, inv });
      } catch (e) {
        setError(`${f.name}: could not read the PDF (${(e as Error).message})`);
      }
    }
    setBusy(null); setLoaded(next); buildRows(next);
  }

  const update = (code: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => {
    if (r.code !== code) return r;
    const n = { ...r, ...patch };
    // a new category can change the markup (cigarettes / rolling tobacco)
    if (patch.category && !r.existing) { const p = sellingPrice(r.line, patch.category); if (p !== null) n.price = p.toFixed(2); }
    // typing a price for a new product (no RRP on the invoice) selects it; clearing it unselects it
    if (patch.price !== undefined && !r.existing && patch.include === undefined) n.include = patch.price.trim() !== "" && Number(patch.price) >= 0;
    return n;
  }));

  const allOk = loaded.every((l) => l.inv.sections.every((s) => s.ok) && !l.inv.unread.length);
  const chosen = rows.filter((r) => r.include);
  const newOnes = chosen.filter((r) => !r.existing);
  const priceChanges = chosen.filter((r) => r.existing);
  const shown = rows.filter((r) => showSame || !r.existing || r.include || Math.abs(Number(r.existing.price) - Number(r.price)) >= 0.005);
  const invalid = chosen.filter((r) => !r.name.trim() || !(Number(r.price) >= 0) || r.price === "");

  async function apply() {
    if (invalid.length) { setError(`Fix ${invalid.length} row(s) with no name or price first.`); return; }
    setBusy("Saving…"); setError(null);
    try {
      if (newOnes.length) {
        const { error } = await supabase.from("products").insert(newOnes.map((r) => ({
          sku: r.code, name: r.name.trim(), category: r.category, price: Math.round(Number(r.price) * 100) / 100,
          age_restricted: AGE_RESTRICTED.has(r.category), in_stock: true,
        })));
        if (error) throw error;
      }
      for (const r of priceChanges) {
        const { error } = await supabase.from("products").update({ price: Math.round(Number(r.price) * 100) / 100 }).eq("id", r.existing!.id);
        if (error) throw error;
      }
      setDone(`Added ${newOnes.length} new product${newOnes.length === 1 ? "" : "s"} and updated ${priceChanges.length} price${priceChanges.length === 1 ? "" : "s"}.`);
      setLoaded([]); setRows([]); await loadExisting();
    } catch (e) {
      setError(errorMessage(e as Error));
    } finally {
      setBusy(null);
    }
  }

  const categories = store?.categories ?? [];

  return (
    <div className="import-page">
      <div className="row spread" style={{ marginBottom: "0.6rem" }}>
        <div>
          <h1 style={{ margin: 0 }}>Import supplier invoice</h1>
          <p className="muted" style={{ margin: "0.2rem 0 0" }}>
            Upload invoice PDFs from Booker or any other wholesaler (e.g. Vape Supplier). New products are added with their selling price (the RRP printed on the invoice, +50p cigarettes, +£1 rolling tobacco, never on price-marked packs), and changed prices are updated. When an invoice has no RRP for a product, type the selling price: products left without a price are skipped. Nothing is saved until you press the button.
          </p>
        </div>
      </div>

      <label className={`import-drop ${busy ? "busy" : ""}`}>
        <input type="file" accept="application/pdf,.pdf" multiple onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} disabled={!!busy || existing === null} />
        <strong>{busy ?? (existing === null ? "Loading products…" : "Choose invoice PDFs")}</strong>
        <span className="muted small">You can pick several at once.</span>
      </label>

      {error ? <div className="notice error" style={{ marginTop: "1rem" }}>{error}</div> : null}
      {done ? <div className="notice success" style={{ marginTop: "1rem" }}>{done}</div> : null}

      {loaded.length ? (
        <div className="import-invoices">
          {loaded.map(({ file, inv }) => (
            <div key={file} className={`card import-inv ${inv.sections.every((s) => s.ok) && !inv.unread.length ? "ok" : "warn"}`}>
              <strong>{inv.supplier} invoice {inv.number ?? "?"}</strong> <span className="muted small">{inv.date ?? ""}{inv.kind === "booker" && inv.branch ? ` · ${inv.branch}` : ""} · {inv.lines.length} lines</span>
              <div className="import-checks">
                {inv.sections.map((s) => (
                  <span key={s.name} className={`status-pill ${s.ok ? "live" : "warn"}`} title={s.ok ? "Adds up to the invoice's own total" : `Read ${s.total} but the invoice says ${s.expected ?? "nothing"}`}>
                    {s.ok ? "✓" : "✗"} {s.name.toLowerCase()}
                  </span>
                ))}
              </div>
              {inv.notSupplied.length ? <div className="muted small" title={inv.notSupplied.join("\n")}>Not supplied or no charge (skipped): {inv.notSupplied.length}</div> : null}
              {inv.unread.length ? <div className="notice error small">Lines that couldn&apos;t be read: {inv.unread.join(" | ")}</div> : null}
            </div>
          ))}
        </div>
      ) : null}

      {!allOk && loaded.length ? (
        <div className="notice error" style={{ marginTop: "0.8rem" }}>
          An invoice didn&apos;t add up to its own totals, so a line may have been misread or missed. Check the rows carefully against the PDF before saving.
        </div>
      ) : null}

      {rows.length ? (
        <>
          <div className="row spread import-bar">
            <span><strong>{newOnes.length}</strong> new · <strong>{priceChanges.length}</strong> price change{priceChanges.length === 1 ? "" : "s"} selected</span>
            <label className="switch small"><input type="checkbox" checked={showSame} onChange={(e) => setShowSame(e.target.checked)} /><span className="track" />Show unchanged</label>
            <button className="btn" onClick={apply} disabled={!!busy || !chosen.length}>Save {chosen.length} change{chosen.length === 1 ? "" : "s"}</button>
          </div>
          <div className="card table-wrap" style={{ padding: 0 }}>
            <table className="import-table">
              <thead>
                <tr><th></th><th>Code</th><th>Product</th><th>Category</th><th className="num">Invoice RRP</th><th className="num">Selling price</th><th>Status</th></tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const was = r.existing ? Number(r.existing.price) : null;
                  const changed = was !== null && r.price !== "" && Math.abs(was - Number(r.price)) >= 0.005;
                  return (
                    <tr key={r.code} className={r.include ? "" : "dim"}>
                      <td><input type="checkbox" checked={r.include} onChange={(e) => update(r.code, { include: e.target.checked })} aria-label={`Include ${r.name}`} /></td>
                      <td className="muted small">{r.code}</td>
                      <td>
                        {r.existing ? <span>{r.name}</span> : (
                          <input className="import-input" value={r.name} onChange={(e) => update(r.code, { name: e.target.value })} aria-label={`Name for ${r.code}`} />
                        )}
                        <div className="muted small">
                          {r.supplier}: {r.line.description}
                          {r.kind === "booker" ? ` · ${r.line.caseCount} × ${r.line.packSize}` : ` · cost ${formatMoney(store, r.line.casePrice)}${r.line.caseCount > 1 ? ` per ${r.line.caseCount}` : " each"}`}
                          {r.line.priceMarked ? " · price-marked" : ""}
                        </div>
                        {r.similar ? <div className="small" style={{ color: "var(--warn)" }}>Already in the shop as &quot;{r.similar.name}&quot;? Untick if it&apos;s the same product.</div> : null}
                      </td>
                      <td>
                        {r.existing ? <span className="small">{r.category}</span> : (
                          <select className="import-input" value={r.category} onChange={(e) => update(r.code, { category: e.target.value })} aria-label={`Category for ${r.code}`}>
                            {[...new Set([...categories, r.category])].map((c) => <option key={c}>{c}</option>)}
                          </select>
                        )}
                      </td>
                      <td className="num">{r.line.rrp === null ? <span className="muted">none</span> : formatMoney(store, r.line.rrp)}</td>
                      <td className="num">
                        <input className="import-input price" inputMode="decimal" value={r.price} onChange={(e) => update(r.code, { price: e.target.value })} aria-label={`Price for ${r.code}`} />
                      </td>
                      <td className="small">
                        {!r.existing ? <span className="status-pill info">New</span>
                          : changed ? <span className="status-pill warn">{formatMoney(store, was!)} → {formatMoney(store, Number(r.price))}</span>
                          : <span className="status-pill">No change</span>}
                        {r.line.rrp === null && !r.existing ? <div className="muted small">No RRP on invoice: enter a price</div> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
