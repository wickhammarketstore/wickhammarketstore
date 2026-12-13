#!/usr/bin/env node
/**
 * Bulk-import products from a CSV into this store's Supabase project.
 *
 *   node scripts/import-products.mjs <products.csv>            # dry run: shows what would change
 *   node scripts/import-products.mjs <products.csv> --apply    # writes to the database
 *
 * CSV columns (header names; extra columns are ignored):
 *   sku | booker_code   product code (required; matches existing products on re-import)
 *   name, category, price_gbp | price
 *   age_restricted      TRUE/FALSE (optional)
 *   description         (optional)
 *   in_stock            TRUE/FALSE (optional; only used for NEW products)
 *
 * Re-running is safe:
 *   - new codes are added;
 *   - existing codes get name / category / price / 18+ / description updated;
 *   - stock status and photos set by staff are never overwritten;
 *   - rows without a price are skipped and reported; nothing is ever deleted.
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (from .env.local).
 */
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const [file, ...flags] = process.argv.slice(2);
const APPLY = flags.includes("--apply");
if (!file || !existsSync(file)) {
  console.error("Usage: node scripts/import-products.mjs <products.csv> [--apply]");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

// ---- CSV parsing (RFC 4180: quoted fields, doubled quotes, commas/newlines inside quotes)
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

const [header, ...data] = parseCsv(readFileSync(file, "utf8").replace(/^﻿/, ""));
const col = (...names) => names.map((n) => header.indexOf(n)).find((i) => i >= 0) ?? -1;
const C = {
  sku: col("sku", "booker_code"), name: col("name"), category: col("category"), price: col("price_gbp", "price"),
  age: col("age_restricted"), desc: col("description"), stock: col("in_stock"),
};
for (const k of ["sku", "name", "price"]) {
  if (C[k] < 0) { console.error(`CSV is missing a "${k}" column`); process.exit(1); }
}
const bool = (v) => /^(true|yes|1|y)$/i.test((v ?? "").trim());

const incoming = [];
const skipped = [];
const seen = new Set();
for (const r of data) {
  const sku = r[C.sku]?.trim();
  const name = r[C.name]?.trim();
  const price = Number(r[C.price]);
  if (!sku || !name) { skipped.push(`(row without code or name: ${r.join(" ").slice(0, 60)})`); continue; }
  if (seen.has(sku)) { skipped.push(`${sku} ${name}: duplicate code in CSV`); continue; }
  seen.add(sku);
  if (!r[C.price]?.trim() || !Number.isFinite(price) || price < 0) { skipped.push(`${sku} ${name}: no price`); continue; }
  incoming.push({
    sku,
    name,
    category: C.category >= 0 ? r[C.category].trim() || null : null,
    price: Math.round(price * 100) / 100,
    age_restricted: C.age >= 0 ? bool(r[C.age]) : false,
    description: C.desc >= 0 ? r[C.desc].trim() || null : null,
    in_stock: C.stock >= 0 && r[C.stock].trim() ? bool(r[C.stock]) : true,
  });
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

// ---- existing products by sku
const existing = new Map();
for (let from = 0; ; from += 1000) {
  const { data: page, error } = await db.from("products").select("id, sku, name, category, price, age_restricted, description").not("sku", "is", null).range(from, from + 999);
  if (error) { console.error("Could not read products:", error.message); process.exit(1); }
  for (const p of page) existing.set(p.sku, p);
  if (page.length < 1000) break;
}

const inserts = [];
const updates = [];
let unchanged = 0;
for (const p of incoming) {
  const cur = existing.get(p.sku);
  if (!cur) { inserts.push(p); continue; }
  const patch = {};
  if (cur.name !== p.name) patch.name = p.name;
  if ((cur.category ?? null) !== p.category) patch.category = p.category;
  if (Number(cur.price) !== p.price) patch.price = p.price;
  if (cur.age_restricted !== p.age_restricted) patch.age_restricted = p.age_restricted;
  if (p.description !== null && cur.description !== p.description) patch.description = p.description;
  if (Object.keys(patch).length) updates.push({ id: cur.id, sku: p.sku, name: p.name, patch, oldPrice: Number(cur.price) });
  else unchanged++;
}

// ---- report
console.log(`${file}: ${data.length} rows`);
console.log(`  new products:     ${inserts.length}`);
console.log(`  updated:          ${updates.length}`);
console.log(`  unchanged:        ${unchanged}`);
console.log(`  skipped:          ${skipped.length}`);
for (const s of skipped) console.log(`    - ${s}`);
const priceChanges = updates.filter((u) => "price" in u.patch);
if (priceChanges.length) {
  console.log(`  price changes:`);
  for (const u of priceChanges.slice(0, 30)) console.log(`    - ${u.name}: £${u.oldPrice.toFixed(2)} → £${u.patch.price.toFixed(2)}`);
  if (priceChanges.length > 30) console.log(`    … and ${priceChanges.length - 30} more`);
}

if (!APPLY) {
  console.log(`\nDry run: nothing written. Re-run with --apply to import.`);
  process.exit(0);
}

// ---- write
let failed = 0;
for (let i = 0; i < inserts.length; i += 200) {
  const batch = inserts.slice(i, i + 200);
  const { error } = await db.from("products").insert(batch);
  if (error) { failed += batch.length; console.error(`Insert batch ${i / 200 + 1} failed: ${error.message}`); }
}
for (const u of updates) {
  const { error } = await db.from("products").update(u.patch).eq("id", u.id);
  if (error) { failed++; console.error(`Update ${u.sku} failed: ${error.message}`); }
}
const { count } = await db.from("products").select("id", { count: "exact", head: true });
console.log(`\n${failed ? `Finished with ${failed} failure(s).` : "Import complete."} Products in the store now: ${count}`);
process.exit(failed ? 1 : 0);
