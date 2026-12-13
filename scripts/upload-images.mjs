#!/usr/bin/env node
/**
 * Upload images to this store's Cloudinary account (signed Upload API: not subject to the
 * Admin API hourly limit). Prints a JSON map of file name -> delivery URL.
 *
 *   node scripts/upload-images.mjs <folder-in-cloudinary> <file> [file...]
 *
 * Re-uploading the same file name overwrites it (same URL path, new version).
 * Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET (from .env.local).
 */
import { readFileSync, existsSync } from "node:fs";
import { basename, extname } from "node:path";
import { createHash } from "node:crypto";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const cloud = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const secret = process.env.CLOUDINARY_API_SECRET;
const [folder, ...files] = process.argv.slice(2);
if (!cloud || !apiKey || !secret || !folder || !files.length) {
  console.error("Usage: node scripts/upload-images.mjs <folder> <file> [file...]  (needs CLOUDINARY_* in .env.local)");
  process.exit(1);
}

const sign = (params) =>
  createHash("sha1")
    .update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&") + secret)
    .digest("hex");

const result = {};
let failed = 0;
for (const file of files) {
  const publicId = basename(file, extname(file)).toLowerCase().replace(/[^a-z0-9-_]+/g, "-");
  const params = { folder, overwrite: "true", public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  form.append("file", new Blob([readFileSync(file)]), basename(file));
  for (const [k, v] of Object.entries(params)) form.append(k, String(v));
  form.append("api_key", apiKey);
  form.append("signature", sign(params));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
  const body = await res.json();
  if (!res.ok) {
    failed++;
    console.error(`✗ ${file}: ${body.error?.message ?? res.status}`);
    continue;
  }
  result[basename(file)] = body.secure_url;
  console.error(`✓ ${basename(file)}  ${body.width}x${body.height}  ${(body.bytes / 1024).toFixed(0)} KB`);
}
console.log(JSON.stringify(result, null, 2));
process.exit(failed ? 1 : 0);
