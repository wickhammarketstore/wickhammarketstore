/**
 * Booker invoice reader (text-based PDFs as emailed / downloaded from Booker).
 *
 * A product line looks like:
 *   307566 Cadbury Brunch Bar PM139 8 112g 1 5.69 P 5.69 B 1.39 38.6%
 *   code   description              case size qty price [flag] value vat rrp por
 * Each section ends with "<NAME> SUB-TOTAL : ITEMS n GOODS : 174.42 EXC.VAT", which we use to prove
 * every line was read correctly (sum of line values must equal Booker's subtotal).
 */

export interface InvoiceLine {
  code: string;
  description: string;
  caseCount: number;
  packSize: string;
  qty: number;
  casePrice: number;
  value: number;
  vat: "A" | "B";
  rrp: number | null;
  section: string;
  /** Price printed on the pack (PMxxx / PMP): never marked up */
  priceMarked: boolean;
}

export interface InvoiceSection { name: string; expected: number | null; total: number; ok: boolean; lines: number }

export interface ParsedInvoice {
  number: string | null;
  date: string | null; // ISO yyyy-mm-dd
  branch: string | null;
  lines: InvoiceLine[];
  sections: InvoiceSection[];
  /** Lines that start with a 6-digit code but could not be read */
  unread: string[];
  /** Ordered but not supplied (out of stock / not available / replaced) */
  notSupplied: string[];
  /** Discounts (free multibuy, promotions) and fees (delivery): count towards totals, never products */
  adjustments: { text: string; amount: number; section: string }[];
  goodsTotal: number | null;
}

const LINE = /^(\d{6})\s+(.+?)\s+(\d{1,3})\s+(\S+)\s+(\d{1,4})\s+(\d+\.\d{2})\s+(?:([A-Z]{1,3})\s+)?(\d+\.\d{2})\s+([AB])(?:\s+(\d+\.\d{2}))?(?:\s+-?[\d.]+%)?\s*$/;
const DISCOUNT = /^(?!.*SUB-TOTAL)(.*?[A-Za-z].*?)\s+([\d,]+\.\d{2})-$/;
const FEE = /^(\d{6})\s+(.*?(?:fee|charge|deposit).*?)\s+(\d+)\s+(\d+\.\d{2})\s+(\d+\.\d{2})\s+([AB])$/i;
const NOT_SUPPLIED = /out of stock|not available|alternative supplied|substitute for|delisted|discontinued/i;
const SUBTOTAL = /^(.+?)\s+SUB-TOTAL\s*:\s*ITEMS\s+\d+\s+GOODS\s*:\s*([\d,]+\.\d{2})/i;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function parseBookerInvoice(text: string): ParsedInvoice {
  const rows = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const lines: InvoiceLine[] = [];
  const sections: InvoiceSection[] = [];
  const unread: string[] = [];
  const notSupplied: string[] = [];
  const adjustments: { text: string; amount: number; section: string }[] = [];
  let pending: InvoiceLine[] = [];
  let pendingAdj: { text: string; amount: number; section: string }[] = [];
  let number: string | null = null, date: string | null = null, branch: string | null = null, goodsTotal: number | null = null;

  for (const r of rows) {
    const inv = /INVOICE NUMBER\s+(\d+)/i.exec(r); if (inv && !number) number = inv[1];
    const dt = /DATE\s+(\d{2})\/(\d{2})\/(\d{2,4})/i.exec(r);
    if (dt && !date) date = `${dt[3].length === 2 ? "20" + dt[3] : dt[3]}-${dt[2]}-${dt[1]}`;
    const br = /^BRANCH\s+(\d+\s+[A-Z][A-Z ]*)/.exec(r); if (br && !branch) branch = br[1].trim();
    const gt = /TOTALS:\s*GOODS\s+([\d,]+\.\d{2})/i.exec(r); if (gt) goodsTotal = Number(gt[1].replace(/,/g, ""));

    const m = LINE.exec(r);
    if (m) {
      const [, code, desc, caseCount, packSize, qty, casePrice, , value, vat, rrp] = m;
      const description = desc.trim();
      const line: InvoiceLine = {
        code, description, caseCount: Number(caseCount), packSize, qty: Number(qty), casePrice: Number(casePrice),
        value: Number(value), vat: vat as "A" | "B", rrp: rrp ? Number(rrp) : null, section: "",
        priceMarked: /\bPMP?\s?\d*p?\b|\bP\/M\b/i.test(description),
      };
      lines.push(line); pending.push(line);
      continue;
    }
    const fee = FEE.exec(r);
    if (fee) { const a = { text: fee[2], amount: Number(fee[5]), section: "" }; adjustments.push(a); pendingAdj.push(a); continue; }
    const disc = DISCOUNT.exec(r);
    if (disc) { const a = { text: disc[1].trim(), amount: -Number(disc[2].replace(/,/g, "")), section: "" }; adjustments.push(a); pendingAdj.push(a); continue; }
    if (/^\d{6}\s/.test(r) && NOT_SUPPLIED.test(r)) { notSupplied.push(r); continue; }
    if (/^\d{6}\s/.test(r) && !/^\d{6}\s+\d{6}/.test(r)) unread.push(r);

    const st = SUBTOTAL.exec(r);
    if (st) {
      const name = st[1].replace(/^-+\s*/, "").trim();
      const expected = Number(st[2].replace(/,/g, ""));
      for (const l of pending) l.section = name;
      for (const a of pendingAdj) a.section = name;
      const total = round2(pending.reduce((n, l) => n + l.value, 0) + pendingAdj.reduce((n, a) => n + a.amount, 0));
      sections.push({ name, expected, total, ok: Math.abs(total - expected) < 0.005, lines: pending.length });
      pending = []; pendingAdj = [];
    }
  }
  // A fee/discount printed after the subtotal that already includes it (e.g. delivery fee under NON-FOOD):
  // credit it to the one section it exactly balances.
  if (!pending.length && pendingAdj.length) {
    const adj = round2(pendingAdj.reduce((n, x) => n + x.amount, 0));
    const fit = sections.filter((sec) => !sec.ok && sec.expected !== null && Math.abs(sec.total + adj - sec.expected) < 0.005);
    if (fit.length === 1) { fit[0].total = round2(fit[0].total + adj); fit[0].ok = true; for (const x of pendingAdj) x.section = fit[0].name; }
  }
  if (pending.length) {
    // invoices without section subtotals (e.g. a single tobacco section): check against the goods total
    for (const l of pending) l.section = l.section || "INVOICE";
    const total = round2(pending.reduce((n, l) => n + l.value, 0));
    const expected = sections.length ? null : goodsTotal;
    sections.push({ name: sections.length ? "Lines after last subtotal" : "Invoice total", expected, total, ok: expected === null ? false : Math.abs(total - expected) < 0.005, lines: pending.length });
  }
  return { number, date, branch, lines, sections, unread, notSupplied, adjustments, goodsTotal };
}

/** One row per product code (an invoice can list the same code twice). Latest line wins for price. */
export function uniqueProducts(lines: InvoiceLine[]): InvoiceLine[] {
  const by = new Map<string, InvoiceLine>();
  for (const l of lines) by.set(l.code, { ...l, qty: (by.get(l.code)?.qty ?? 0) + l.qty });
  return [...by.values()];
}

/** "Cad Drinking Hot Choc PM299" + "250g" -> "Cad Drinking Hot Choc 250g" (staff can tidy further). */
export function suggestName(l: InvoiceLine): string {
  let n = l.description.replace(/\s*\b(PMP?\s?\d*p?|P\/M|TTT)\b/gi, "").replace(/\s{2,}/g, " ").trim();
  const size = l.packSize.replace(/ltr$/i, "L").replace(/(\d)ltr/i, "$1L");
  if (!n.toLowerCase().includes(size.toLowerCase())) n = `${n} ${size}`;
  return n;
}

/** Best-guess website category from the invoice section and the description. Staff confirm it. */
export function suggestCategory(l: InvoiceLine, brandCategory?: Map<string, string>): string {
  const d = l.description.toLowerCase(), s = l.section.toLowerCase();
  const liquid = /^\d+(\.\d+)?(ml|cl|l|ltr)$|x\d+(\.\d+)?(ml|cl|l)$/i.test(l.packSize);
  if (/tobacco/.test(s) || /\bks\b|king ?size|superking|cigarette|\b20s\b/.test(d + " " + l.packSize.toLowerCase())) {
    if (/\d+g$/.test(l.packSize) && !/cigar/.test(d)) return "Rolling Tobacco";
    if (/cigar/.test(d)) return "Cigars";
    if (/vape|pod|pouch|nicotine|velo|lost mary|elf ?bar/.test(d)) return "Vapes & Nicotine";
    return "Cigarettes";
  }
  if (/vape|pods?\b|nicotine|pouch|lost mary|elf ?bar|ivg/.test(d)) return "Vapes & Nicotine";
  if (/wine|spirit|beer/.test(s)) return isSpirit(d) ? "Spirits" : "Beers, Wines & Cider";
  if (/frozen/.test(s)) return "Frozen";
  if (/confection/.test(s)) return /crisp|snack|popcorn|nuts?\b/.test(d) ? "Biscuits & Snacks" : "Chocolate & Sweets";
  if (/chill/.test(s)) return /loaf|bread|roll|bagel|crumpet|muffin|flapjack|cake/.test(d) ? "Bakery" : "Fresh & Chilled";
  if (/non-food/.test(s)) return /dog|cat|pet|felix|whiskas|pedigree/.test(d) ? "Pet Care" : /shampoo|tooth|paracetamol|ibuprofen|razor|deodor|plaster/.test(d) ? "Health & Beauty" : "Household";
  if (/fruit|veg|banana|apple|potato|onion|tomato|cucumber|carrot/.test(s + " " + d) && /fruit|veg/.test(s)) return "Fruit & Veg";
  // biscuits/snacks: Booker abbreviates heavily (Digs, Ckie, McVs ...)
  if (/biscuit|cookie|ckie|digs\b|digestive|wafer|jaffa|cheddars|penguin|teacake|hobnob|bourbon|custard cream|rich tea|shortbread|oreo|gold bar|mcv|crisp|cheese ?& ?onion|salt ?& ?vinegar|ready salted|raiders|wotsits|quavers|monster munch|hula|pringles|doritos|popcorn|nuts?\b|crackers?|brunch bar|cereal bar/.test(d)) return "Biscuits & Snacks";
  // same brand as products already in the shop (first word of the name), e.g. "Ribena ..." -> Soft Drinks
  const brand = d.split(/\s+/)[0];
  if (brandCategory?.has(brand)) return brandCategory.get(brand)!;
  if (/hot choc|cocoa|coffee|tea\b|gravy|soup/.test(d)) return "Food Cupboard";
  if (liquid || /cola|juice|water|lemonade|energy|squash|cordial|pepsi|fanta|sprite|tango|irn|lucozade|red bull|monster/.test(d)) return "Soft Drinks";
  if (/crisp|snack|biscuit|cookie|popcorn|pringles|doritos|raiders|wotsits|quavers|monster munch|hula|nuts?\b|crackers?/.test(d)) return "Biscuits & Snacks";
  if (/dog|cat|pet|felix|whiskas|pedigree|bakers/.test(d)) return "Pet Care";
  if (/choc|sweet|mint|gum|haribo|candy/.test(d)) return "Chocolate & Sweets";
  return "Food Cupboard";
}

/** Brand (first word of the name, lower case) -> the category most of that brand's products use. */
export function brandCategories(products: { name: string; category: string | null }[]): Map<string, string> {
  const tally = new Map<string, Map<string, number>>();
  for (const p of products) {
    if (!p.category) continue;
    const b = p.name.toLowerCase().split(/\s+/)[0];
    if (b.length < 3) continue;
    const t = tally.get(b) ?? new Map(); t.set(p.category, (t.get(p.category) ?? 0) + 1); tally.set(b, t);
  }
  const out = new Map<string, string>();
  for (const [b, t] of tally) { const [cat, n] = [...t].sort((x, y) => y[1] - x[1])[0]; const total = [...t.values()].reduce((a, c) => a + c, 0); if (n / total >= 0.7) out.set(b, cat); }
  return out;
}

/** Selling-price rules (same as store-data/wickham/build-products.mjs). */
export const MARKUP: Record<string, number> = { Cigarettes: 0.5, "Rolling Tobacco": 1.0 };
export const AGE_RESTRICTED = new Set(["Beers, Wines & Cider", "Spirits", "Cigarettes", "Rolling Tobacco", "Cigars", "Vapes & Nicotine"]);

/**
 * Bottled spirits (whisky, vodka, gin, rum, brandy…) for the Spirits category. Pre-mixed cans
 * ("Vodka & Tango 330ml Can"), liqueurs and alcopops stay in Beers, Wines & Cider.
 */
export function isSpirit(description: string): boolean {
  const d = description.toLowerCase();
  if (/\bcans?\b|\b(250|275|330|440|500|568)\s?ml\b|\bice\b|soop|liqueur|cream|schnapps|martini|vermouth|prosecco/.test(d)) return false;
  return /whisk(e)?y|vodka|\bgin\b|\brum\b|brandy|cognac|tequila|bourbon|scotch|single malt|bacardi|captain morgan|famous grouse|teacher'?s|jura|glen\s?moray|gordon'?s|smirnoff|jack daniel|jameson|bell'?s|glen'?s|chekov|courvoisier|hennessy|kraken|sailor jerry|morgan spiced/.test(d);
}

export function sellingPrice(l: InvoiceLine, category: string): number | null {
  if (l.rrp === null) return null;
  return round2(l.rrp + (l.priceMarked ? 0 : MARKUP[category] ?? 0));
}

/** Text lines from a PDF, using pdf.js text positions (items on the same baseline become one line). */
export async function pdfToText(data: ArrayBuffer, pdfjs: { getDocument: (src: any) => { promise: Promise<any> } }): Promise<string> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, verbosity: 0 }).promise;
  const out: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const it of content.items as { str: string; transform: number[] }[]) {
      if (!it.str || !it.str.trim()) continue;
      const y = Math.round(it.transform[5]);
      const key = [...rows.keys()].find((k) => Math.abs(k - y) <= 2) ?? y;
      (rows.get(key) ?? rows.set(key, []).get(key)!).push({ x: it.transform[4], s: it.str });
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) out.push(rows.get(y)!.sort((a, b) => a.x - b.x).map((r) => r.s).join(" "));
  }
  return out.join("\n");
}
