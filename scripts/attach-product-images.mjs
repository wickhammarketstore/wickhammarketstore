#!/usr/bin/env node
/**
 * Attach product photos named by product code (e.g. 279482.jpg) to the matching products.
 * Each photo is uploaded to Cloudinary (<cloudinary-folder>/<code>) and set as the product's image.
 *
 *   node scripts/attach-product-images.mjs <folder>                 # attach everything new once
 *   node scripts/attach-product-images.mjs <folder> --watch         # keep watching for new files
 *   node scripts/attach-product-images.mjs <folder> --dry-run       # show what would happen
 *
 * - Matches the product's code (sku), or an older code listed in products.csv "other_codes".
 * - Never attaches photos to tobacco, cigars, vapes or nicotine products (UK display rules).
 * - Also: <code>_2.jpg, <code>_3.jpg … extra photos (side/back), and <code>.json product details
 *   ({ description, brand, pack_size, ingredients, allergens, may_contain, serving_size,
 *      nutrition: [{ name, per_100, per_serving }], storage, country_of_origin, dietary: [], source }).
 * - Ignores "<code>p.jpg" files (leaflet reference copies kept for comparison).
 * - Remembers what it has done in <folder>/.attached.json, so re-runs only handle new or changed files.
 * Needs CLOUDINARY_* and NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (from .env.local).
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, extname, basename } from "node:path";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const [folder] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const WATCH = process.argv.includes("--watch"), DRY = process.argv.includes("--dry-run");
const CLOUD_FOLDER = process.env.PRODUCT_IMAGE_FOLDER || "wickham/products";
const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = process.env;
if (!folder || !cloud || !apiKey || !secret) {
  console.error("Usage: node scripts/attach-product-images.mjs <folder> [--watch] [--dry-run]  (needs CLOUDINARY_* in .env.local)");
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const NO_PHOTOS = /tobacco|cigar|cigarette|vape|nicotine/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;
const stateFile = join(folder, ".attached.json");
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};

/** Older Booker codes -> current product code, from products.csv "other_codes" (e.g. a merged duplicate). */
function otherCodeMap() {
  const map = {};
  const csv = "store-data/wickham/products.csv";
  if (!existsSync(csv)) return map;
  const lines = readFileSync(csv, "utf8").replace(/^﻿/, "").split(/\r?\n/);
  const head = lines[0].split(",");
  const iCode = head.indexOf("booker_code"), iOther = head.indexOf("other_codes");
  for (const l of lines.slice(1)) {
    const cells = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "")) ?? [];
    for (const o of (cells[iOther] ?? "").split(/\s+/).filter(Boolean)) map[o] = cells[iCode];
  }
  return map;
}

const sign = (params) => createHash("sha1").update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&") + secret).digest("hex");
async function upload(file, publicId) {
  const params = { folder: CLOUD_FOLDER, overwrite: "true", public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  form.append("file", new Blob([readFileSync(file)]), basename(file));
  for (const [k, v] of Object.entries(params)) form.append(k, String(v));
  form.append("api_key", apiKey);
  form.append("signature", sign(params));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
  return body.secure_url;
}

/** Supplier product data accepted from <code>.json (anything else in the file is ignored). */
const DETAIL_KEYS = ["brand", "pack_size", "ingredients", "allergens", "may_contain", "serving_size", "nutrition", "storage", "country_of_origin", "dietary", "source"];
function readDetails(file) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const details = {};
  for (const k of DETAIL_KEYS) {
    const v = raw[k];
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) continue;
    if (k === "nutrition") {
      if (!Array.isArray(v)) continue;
      details.nutrition = v.filter((r) => r && r.name).map((r) => ({ name: String(r.name), per_100: r.per_100 != null ? String(r.per_100) : undefined, per_serving: r.per_serving != null ? String(r.per_serving) : undefined }));
    } else if (k === "dietary") details.dietary = (Array.isArray(v) ? v : [v]).map(String);
    else if (k === "allergens") details.allergens = Array.isArray(v) ? v.map(String) : String(v);
    else details[k] = String(v).trim();
  }
  const description = typeof raw.description === "string" && raw.description.trim() ? raw.description.trim() : null;
  return { details, description };
}

async function pass() {
  // "<code>p.jpg" files are leaflet reference copies for the owner to compare with the Booker photo: never attached.
  // Accepted: <code>.jpg (main photo), <code>_2.jpg, <code>_3.jpg ... (extra photos), <code>.json (product details).
  const files = readdirSync(folder).filter((f) => (IMAGE.test(f) && !/p\.[a-z]+$/i.test(f)) || /^\d+\.json$/i.test(f));
  const todo = files.filter((f) => { const s = statSync(join(folder, f)); return state[f] !== `${s.size}:${s.mtimeMs}`; })
    // main photos first, so extra photos are added after them
    .sort((a, b) => (/_\d+\./.test(a) ? 1 : 0) - (/_\d+\./.test(b) ? 1 : 0) || a.localeCompare(b));
  if (!todo.length) return 0;
  const { data: products, error } = await db.from("products").select("id, sku, name, category, image_url, images");
  if (error) throw error;
  const bySku = new Map(products.filter((p) => p.sku).map((p) => [p.sku, p]));
  const other = otherCodeMap();
  let done = 0;
  for (const f of todo) {
    const stem = basename(f, extname(f)).trim();
    const m = /^(\d+)(?:_(\d+))?$/.exec(stem);
    const s = statSync(join(folder, f));
    const mark = () => { state[f] = `${s.size}:${s.mtimeMs}`; };
    if (!m) { console.log(`?  ${f}: name not recognised (use <code>.jpg, <code>_2.jpg or <code>.json)`); mark(); continue; }
    const code = m[1], extra = m[2] ? Number(m[2]) : 0;
    const p = bySku.get(code) ?? bySku.get(other[code]);
    if (!p) { console.log(`?  ${f}: no product with code ${code}`); mark(); continue; }
    const isJson = /\.json$/i.test(f);
    if (!isJson && NO_PHOTOS.test(p.category ?? "")) { console.log(`-  ${f}: ${p.name} is ${p.category}, photos not allowed (skipped)`); mark(); continue; }
    if (DRY) { console.log(`would attach ${f} -> ${p.name}`); continue; }
    try {
      if (isJson) {
        const { details, description } = readDetails(join(folder, f));
        const row = { details, ...(description ? { description } : {}) };
        const { error: e } = await db.from("products").update(row).eq("id", p.id);
        if (e) throw e;
        console.log(`✓  ${f} -> ${p.name} (details: ${Object.keys(details).join(", ") || "none"}${description ? ", description" : ""})`);
      } else if (extra >= 2) {
        const url = await upload(join(folder, f), `${p.sku}_${extra}`);
        const imgs = [...(p.images ?? [])];
        imgs[extra - 2] = url;
        const clean = imgs.filter(Boolean);
        const { error: e } = await db.from("products").update({ images: clean }).eq("id", p.id);
        if (e) throw e;
        p.images = clean;
        console.log(`✓  ${f} -> ${p.name} (extra photo ${extra})`);
      } else {
        const url = await upload(join(folder, f), p.sku);
        const { error: e } = await db.from("products").update({ image_url: url }).eq("id", p.id);
        if (e) throw e;
        console.log(`✓  ${f} -> ${p.name}`);
      }
      mark();
      done++;
    } catch (e) {
      console.log(`✗  ${f}: ${e.message} (will retry)`);
    }
  }
  if (!DRY) writeFileSync(stateFile, JSON.stringify(state, null, 1));
  return done;
}

const first = await pass();
const { count } = await db.from("products").select("id", { count: "exact", head: true }).not("image_url", "is", null);
console.log(`${DRY ? "Dry run." : `Attached ${first} photo(s).`} Products with a photo: ${count}`);
if (WATCH) {
  console.log(`Watching ${folder} for new photos (Ctrl+C to stop)…`);
  for (;;) {
    await new Promise((r) => setTimeout(r, 20000));
    try {
      const n = await pass();
      if (n) {
        const { count: c } = await db.from("products").select("id", { count: "exact", head: true }).not("image_url", "is", null);
        console.log(`Attached ${n} more. Products with a photo: ${c}`);
      }
    } catch (e) { console.log(`watch error: ${e.message}`); }
  }
}
