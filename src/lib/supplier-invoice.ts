/**
 * One entry point for supplier invoices: Booker's own layout, or any supplier whose invoice is a plain table
 * of "description  quantity  price  [VAT %]  total" (e.g. Vape Supplier Ltd). Either way the result has the
 * same shape, so the import page treats every supplier alike.
 *
 * Table invoices carry no product codes, so each line gets a stable code made from the supplier's prefix
 * and the description (e.g. "VS-ELUX-LEGEND-NIC-SALT-20MG-…"): the same line on the next invoice finds the
 * product again. Every line is checked (qty × price = total) and so is the invoice (lines = "Total excl. VAT").
 *
 * New supplier with a table invoice: usually nothing to do. To give it a nicer code prefix, add it to SUPPLIERS.
 * A supplier with a different layout needs its own reader, added to readInvoice() like Booker's.
 */
import { parseBookerInvoice, suggestCategory, type InvoiceLine, type ParsedInvoice } from "./booker-invoice";

export type SupplierInvoice = ParsedInvoice & {
  supplier: string;
  /** "booker": Booker layout. "table": generic description/qty/price/total table. */
  kind: "booker" | "table";
};

/** Known suppliers: how to recognise them and the prefix for their product codes. */
const SUPPLIERS: { name: string; prefix: string; match: RegExp }[] = [
  { name: "Vape Supplier", prefix: "VS", match: /vape supplier (ltd|limited)|thevapesupplier/i },
];

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (s: string) => Number(s.replace(/[£,\s]/g, ""));
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Description … 10 £1.15 20% £11.50" (the VAT % and £ signs are optional). */
const ROW = /^(.+?)\s+(\d{1,5})\s+£?\s?(\d[\d,]*\.\d{2})\s+(?:(\d{1,2}(?:\.\d+)?)\s?%\s+)?£?\s?(\d[\d,]*\.\d{2})$/;
/** Rows that end the line-wrapping of a description (headers, footers, totals, bank details). */
const NOT_CONTINUATION = /‧|·|phone:|email:|^description\b|^total|^vat\b|^sub-?total|^title remains|^a\/c|^sort code|^terms|^order number|^invoice|^page \d/i;

export function readInvoice(text: string): SupplierInvoice {
  const booker = parseBookerInvoice(text);
  if (booker.lines.length || /\bbooker\b/i.test(text)) return { ...booker, supplier: "Booker", kind: "booker" };
  return parseTableInvoice(text);
}

export function parseTableInvoice(text: string): SupplierInvoice {
  const rows = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const known = SUPPLIERS.find((s) => s.match.test(text));
  const footerName = rows.map((r) => /^(.+?(?:ltd|limited|plc|llp))\b.*(?:‧|·)/i.exec(r)?.[1]).find(Boolean);
  const supplier = known?.name ?? footerName ?? "Supplier";
  const prefix = known?.prefix
    ?? (supplier.split(/\s+/).filter((w) => !/^(ltd|limited|plc|llp|uk)$/i.test(w)).map((w) => w[0]).join("").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) || "SUP");

  const lines: InvoiceLine[] = [];
  const unread: string[] = [];
  const notSupplied: string[] = [];
  let last: InvoiceLine | null = null;
  let number: string | null = null, date: string | null = null, totalExVat: number | null = null;

  for (const r of rows) {
    const inv = /(?:invoice|order number)\s*(?:no\.?|number)?:?\s*#?(\d{4,})/i.exec(r); if (inv && !number) number = inv[1];
    const d1 = /(?:issue date|invoice date|date)\s*:?\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i.exec(r);
    if (d1 && !date && MONTHS.includes(d1[1].toLowerCase())) date = `${d1[3]}-${String(MONTHS.indexOf(d1[1].toLowerCase()) + 1).padStart(2, "0")}-${d1[2].padStart(2, "0")}`;
    const d2 = /(?:issue date|invoice date|date)\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i.exec(r);
    if (d2 && !date) date = `${d2[3].length === 2 ? "20" + d2[3] : d2[3]}-${d2[2].padStart(2, "0")}-${d2[1].padStart(2, "0")}`;
    const tot = /^(?:total|sub-?total)\s*(?:excl?\.?|excluding|ex\.?)\s*vat\s*:?\s*£?\s?(\d[\d,]*\.\d{2})/i.exec(r); if (tot) totalExVat = num(tot[1]);

    const m = ROW.exec(r);
    if (m) {
      const [, desc, qty, price, vat, total] = m;
      const q = Number(qty), p = num(price), t = num(total);
      if (Math.abs(round2(q * p) - t) >= 0.015) { unread.push(r); last = null; continue; }
      const line: InvoiceLine = {
        code: "", description: desc.trim(), caseCount: 1, packSize: "", qty: q, casePrice: p, value: t,
        vat: vat && Number(vat) > 0 ? "B" : "A", rrp: null, section: supplier, priceMarked: false,
      };
      lines.push(line);
      last = line;
      continue;
    }
    if (last && !NOT_CONTINUATION.test(r) && r.length < 90 && !/£\s?\d/.test(r)) { last.description += " " + r; continue; }
    last = null;
  }

  // Tidy every line now its description is complete.
  const kept: InvoiceLine[] = [];
  for (const l of lines) {
    l.description = l.description.replace(/\s*-\s*$/g, "").replace(/\s{2,}/g, " ").trim();
    const rrp = /\b(RRP|PMP)\s*£\s?(\d+\.\d{2})/i.exec(l.description);
    if (rrp) { l.rrp = Number(rrp[2]); l.priceMarked = rrp[1].toUpperCase() === "PMP"; }
    const pcs = /\[?\b(\d{1,3})\s*(?:pcs|pieces|booklets)\b/i.exec(l.description) ?? /\bx\s?(\d{1,3})\b/i.exec(l.description);
    if (pcs) l.caseCount = Number(pcs[1]);
    l.packSize = /\b\d+(?:\.\d+)?\s?(?:g|kg|ml|cl|l|mg)\b/i.exec(l.description)?.[0] ?? "";
    l.code = `${prefix}-${l.description.toUpperCase().replace(/\bRRP\s*£\s?\d+\.\d{2}|\bPMP\s*£\s?\d+\.\d{2}|- LABELS/g, "").replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "")}`.slice(0, 80);
    if (l.value === 0) { notSupplied.push(`${l.description} (no charge)`); continue; }
    kept.push(l);
  }

  const total = round2(kept.reduce((n, l) => n + l.value, 0));
  return {
    number, date, branch: supplier, lines: kept, unread, notSupplied, adjustments: [], goodsTotal: totalExVat,
    sections: [{ name: "Invoice total", expected: totalExVat, total, ok: totalExVat !== null && Math.abs(total - totalExVat) < 0.005, lines: kept.length }],
    supplier, kind: "table",
  };
}

/** Shop name for a table-invoice line: drop case counts, RRP/PMP, "[…]" brackets and stray dashes. */
export function tableName(l: InvoiceLine): string {
  return l.description
    .replace(/\b(RRP|PMP)\s*£\s?\d+\.\d{2}/gi, "")
    .replace(/- LABELS/gi, "")
    .replace(/\b\d+(?:\.\d+)?oz\b/gi, "")
    .replace(/\[\s*\d+\s*(?:pcs|pieces|booklets)\s*\]/gi, "")
    .replace(/\[([^\]]*)\]/g, (_, inner: string) => {
      const parts = inner.split("/").map((s) => s.trim()).filter((s) => s && !/^\d+\s*(pcs|pieces|booklets)$/i.test(s));
      return " " + parts.filter((s) => !(/^\d+(\.\d+)?\s?mg$/i.test(s) && new RegExp(`\\b${s.replace(/\s/g, "\\s?")}\\b`, "i").test(l.description.split("[")[0]))).join(" ") + " ";
    })
    .replace(/\s+-\s+/g, " ")
    .replace(/\s*-\s*$/g, "")
    .replace(/\bx\s?\d{1,3}\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Category for a table-invoice line: tobacco/nicotine and confectionery first, then the general rules. */
export function tableCategory(l: InvoiceLine, brands?: Map<string, string>): string {
  const d = l.description.toLowerCase();
  if (/nicotine|pouch|nic salt|e-?liquid|vape|pod kit|\bpods?\b|vaporesso|xros|elux|hayati|lost mary|elf ?bar|\bivg\b/.test(d)) return "Vapes & Nicotine";
  if (/rizla|\braw\b|\bocb\b|\bswan\b|filter tips|rolling papers?|\bpapers?\b|rolling tobacco|\bgrams?\b.*tobacco/.test(d)) return "Rolling Tobacco";
  if (/cigar(?!ette)|cigarillo/.test(d)) return "Cigars";
  if (/terea|heated tobacco|cigarette|\[tobacco\]|\b\d+\s?(pk|s)\b.*tobacco/.test(d)) return "Cigarettes";
  if (/sour patch|mike & ike|milk duds|peelerz|jelly|gumm(y|ies)|bon ?bons|\bsweets\b|candy|choc|toffee|fudge|lolly|lollipop/.test(d)) return "Chocolate & Sweets";
  if (/pretzel|\bnuts?\b|peanut|cashew|pistachio|almond|popcorn|crisps?|snack/.test(d)) return "Biscuits & Snacks";
  return suggestCategory({ ...l, section: "" }, brands);
}

/** Existing product whose name is close to this one (same words, mostly), to warn about duplicates. */
export function similarProduct<T extends { name: string }>(name: string, products: T[]): T | null {
  const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 1));
  const a = words(name);
  let best: T | null = null, score = 0;
  for (const p of products) {
    const b = words(p.name);
    let both = 0;
    for (const w of a) if (b.has(w)) both++;
    const s = both / Math.max(1, Math.min(a.size, b.size));
    if (s > score) { score = s; best = p; }
  }
  return score >= 0.75 ? best : null;
}
