#!/usr/bin/env node
/**
 * Next 16 static export writes per-segment RSC payloads as nested files, e.g.
 *   out/orders/__next.orders/__PAGE__.txt
 * but the client router requests the flattened name
 *   /orders/__next.orders.__PAGE__.txt
 * Static hosts (Cloudflare Pages) don't map one to the other, so client-side
 * navigation would 404 and fall back to full page loads. Write flattened copies.
 */
import { readdirSync, statSync, copyFileSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
let copied = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name.startsWith("__next.")) flatten(dir, full);
      else if (name !== "_next") walk(full);
    }
  }
}

function flatten(base, segDir) {
  const stack = [segDir];
  while (stack.length) {
    const d = stack.pop();
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) stack.push(full);
      else if (name.endsWith(".txt")) {
        const flat = join(base, relative(base, full).split(sep).join("."));
        if (!existsSync(flat)) {
          copyFileSync(full, flat);
          copied++;
        }
      }
    }
  }
}

if (!existsSync(OUT)) {
  console.error("postbuild: ./out not found (run next build first)");
  process.exit(1);
}
walk(OUT);
console.log(`postbuild: wrote ${copied} flattened RSC segment file(s)`);
