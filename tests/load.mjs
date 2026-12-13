#!/usr/bin/env node
/**
 * Load test: N customers using the shop at the same time (default 15), plus one staff
 * session watching orders arrive in realtime. Exercises the same backend calls the website
 * makes: store config, full catalog (with offer prices), offers, best sellers, place_order,
 * order history.
 *
 *   node tests/load.mjs            # 15 customers, 1 round each
 *   node tests/load.mjs 15 3       # 15 customers, 3 rounds each (45 orders)
 *   BASE_URL=https://wickhammarketstore.co.uk node tests/load.mjs   # also loads the web pages
 *
 * Creates customers named zzload…@wickham-test.invalid and deletes them (and their orders) at the end.
 * Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (.env.local).
 */
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const N = Number(process.argv[2] ?? 15), ROUNDS = Number(process.argv[3] ?? 1);
const BASE = process.env.BASE_URL?.replace(/\/$/, "");
const STAFF_EMAIL = process.env.LOAD_STAFF_EMAIL, STAFF_PASSWORD = process.env.LOAD_STAFF_PASSWORD;
const tag = `zzload${Date.now().toString().slice(-6)}`;
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const client = () => createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } });

const timings = {}; const errors = [];
async function timed(name, fn) {
  const t = performance.now();
  try { const r = await fn(); (timings[name] ??= []).push(performance.now() - t); return r; }
  catch (e) { errors.push(`${name}: ${e.message}`); (timings[name] ??= []).push(performance.now() - t); return null; }
}
const ok = (r) => { if (r?.error) throw new Error(r.error.message); return r?.data; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };

// ---- set up customers (admin API: no confirmation emails, no sign-up rate limit)
const password = `Load-${Math.random().toString(36).slice(2)}A1!`;
const users = [];
console.log(`Creating ${N} test customers…`);
for (let i = 0; i < N; i++) {
  const email = `${tag}-${i}@wickham-test.invalid`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Load Tester ${i + 1}` } });
  if (error) { console.error("could not create", email, error.message); continue; }
  users.push({ email, id: data.user.id });
}

// ---- optional staff session listening for new orders in realtime
let realtimeSeen = 0; let staff = null;
if (STAFF_EMAIL && STAFF_PASSWORD) {
  staff = client();
  await staff.auth.signInWithPassword({ email: STAFF_EMAIL, password: STAFF_PASSWORD });
  await new Promise((resolve) => {
    staff.channel("load-orders").on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, () => realtimeSeen++)
      .subscribe((s) => s === "SUBSCRIBED" && resolve());
    setTimeout(resolve, 8000);
  });
}

// ---- one customer's visit
async function visit(u, round) {
  const sb = client();
  if (BASE) {
    await timed("web: home page", async () => { const r = await fetch(`${BASE}/`); if (!r.ok) throw new Error(`HTTP ${r.status}`); await r.text(); });
    await timed("web: shop page", async () => { const r = await fetch(`${BASE}/shop`); if (!r.ok) throw new Error(`HTTP ${r.status}`); await r.text(); });
  }
  await timed("store config", async () => ok(await sb.from("stores").select("*").single()));
  const products = await timed("catalog (all products + offer prices)", async () =>
    ok(await sb.from("products").select("*, sale_price").eq("in_stock", true).order("category").order("name")));
  await timed("offers", async () => ok(await sb.from("offers").select("*").eq("active", true)));
  await timed("best sellers", async () => ok(await sb.rpc("best_sellers", { p_limit: 16 })));
  await timed("sign in", async () => ok(await sb.auth.signInWithPassword({ email: u.email, password })));
  if (!products?.length) return;
  const picks = Array.from({ length: 3 }, () => products[Math.floor(Math.random() * products.length)]);
  await timed("place order", async () => ok(await sb.rpc("place_order", {
    p_items: picks.map((p) => ({ product_id: p.id, quantity: 1 + Math.floor(Math.random() * 2) })),
    p_notes: `load test round ${round}`,
  })));
  await timed("my orders", async () => ok(await sb.from("orders").select("*, order_items(*)").order("created_at", { ascending: false })));
}

let exitCode = 0;
try {
  console.log(`${users.length} customers shopping at the same time, ${ROUNDS} round(s)…`);
  const t0 = performance.now();
  for (let r = 1; r <= ROUNDS; r++) await Promise.all(users.map((u) => visit(u, r)));
  const wall = (performance.now() - t0) / 1000;
  await new Promise((r) => setTimeout(r, 2500)); // let realtime events arrive

  console.log(`\nFinished in ${wall.toFixed(1)}s\n`);
  console.log("Step                                       calls   median    95th     worst");
  for (const [name, a] of Object.entries(timings)) {
    console.log(`${name.padEnd(42)} ${String(a.length).padStart(5)} ${pct(a, 50).toFixed(0).padStart(6)}ms ${pct(a, 95).toFixed(0).padStart(6)}ms ${Math.max(...a).toFixed(0).padStart(7)}ms`);
  }
  const { count } = await admin.from("orders").select("id", { count: "exact", head: true }).in("customer_id", users.map((u) => u.id));
  console.log(`\nOrders placed: ${count} of ${users.length * ROUNDS} expected`);
  if (staff) console.log(`Staff screen saw ${realtimeSeen} new orders live`);
  console.log(errors.length ? `\n${errors.length} error(s):\n  ${[...new Set(errors)].slice(0, 10).join("\n  ")}` : "\nNo errors.");
  if (errors.length || count !== users.length * ROUNDS) exitCode = 1;
} finally {
  // ---- clean up everything this run created
  const ids = users.map((u) => u.id);
  const { data: orders } = await admin.from("orders").select("id").in("customer_id", ids);
  if (orders?.length) {
    await admin.from("order_items").delete().in("order_id", orders.map((o) => o.id));
    await admin.from("orders").delete().in("id", orders.map((o) => o.id));
  }
  for (const id of ids) await admin.auth.admin.deleteUser(id);
  if (staff) { await staff.removeAllChannels(); await staff.auth.signOut(); }
  console.log(`Cleaned up ${ids.length} test customers and ${orders?.length ?? 0} orders.`);
}
process.exit(exitCode);
