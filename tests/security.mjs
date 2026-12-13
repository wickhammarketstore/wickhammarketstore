#!/usr/bin/env node
/**
 * Database-level checks of the access rules (RLS, grants, place_order).
 * Talks to the real Supabase project in .env.local. Creates throwaway customer
 * accounts and products prefixed "ZZTEST", and removes them at the end.
 *
 *   node tests/security.mjs
 */
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const STAFF = { email: process.env.TEST_STAFF_EMAIL, password: process.env.TEST_STAFF_PASSWORD };
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SERVICE, opts);
const tag = `ZZTEST-${Date.now()}`;

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
  if (!ok) failures++;
};

async function client(email, password) {
  const c = createClient(URL, ANON, opts);
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign in ${email}: ${error.message}`);
  return c;
}
async function newCustomer(name) {
  const c = createClient(URL, ANON, opts);
  const email = `${tag.toLowerCase()}-${name}@wickham-test.invalid`;
  const { data, error } = await c.auth.signUp({ email, password: "Passw0rd!x", options: { data: { full_name: `ZZTEST ${name}` } } });
  if (error) throw new Error(`signup: ${error.message}`);
  return { c, id: data.user.id, session: data.session };
}

const anon = createClient(URL, ANON, opts);
const staff = await client(STAFF.email, STAFF.password);
const createdUsers = [];
const createdProducts = [];

try {
  // --- store config
  const { data: store } = await anon.from("stores").select("*").single();
  check("anon can read the store config row", !!store?.name, store?.name);
  const sUpd = await staff.from("stores").update({ name: "hacked" }).eq("id", store.id).select();
  check("nobody (even staff) can change store config from the browser", !!sUpd.error || sUpd.data.length === 0);

  // --- products: staff create
  const p1 = await staff.from("products").insert({ name: `${tag} Bread`, price: 1.5, category: "Bakery" }).select().single();
  const p2 = await staff.from("products").insert({ name: `${tag} Milk`, price: 0.95, category: "Fresh & Chilled" }).select().single();
  check("staff can add products", !p1.error && !p2.error, p1.error?.message || p2.error?.message);
  createdProducts.push(p1.data.id, p2.data.id);

  // --- customers
  const A = await newCustomer("alice");
  const B = await newCustomer("bob");
  createdUsers.push(A.id, B.id);
  check("customer signup gives an immediate session (no email confirmation)", !!A.session);
  const { data: profA } = await A.c.from("profiles").select("*").eq("id", A.id).single();
  check("new signup has role = customer", profA?.role === "customer");

  // role escalation attempts
  const esc = await A.c.from("profiles").update({ role: "staff" }).eq("id", A.id).select();
  check("customer cannot promote themselves to staff", !!esc.error, esc.error?.message);
  const esc2 = createClient(URL, ANON, opts);
  const evil = await esc2.auth.signUp({
    email: `${tag.toLowerCase()}-evil@wickham-test.invalid`,
    password: "Passw0rd!x",
    options: { data: { full_name: "evil", role: "staff" } },
  });
  createdUsers.push(evil.data.user.id);
  const { data: evilProf } = await esc2.from("profiles").select("role").single();
  check("signup metadata cannot grant staff role", evilProf?.role === "customer");

  // product write attempts by customer / anon
  const cIns = await A.c.from("products").insert({ name: `${tag} Bad`, price: 1 }).select();
  check("customer cannot add products", !!cIns.error || cIns.data.length === 0);
  const cUpd = await A.c.from("products").update({ price: 0.01 }).eq("id", p1.data.id).select();
  check("customer cannot change prices", !!cUpd.error || cUpd.data.length === 0);
  const aUpd = await anon.from("products").update({ in_stock: false }).eq("id", p1.data.id).select();
  check("anonymous visitor cannot change stock", !!aUpd.error || aUpd.data.length === 0);

  // --- catalog filter
  await staff.from("products").update({ in_stock: false }).eq("id", p2.data.id);
  const { data: cat } = await anon.from("products").select("id").eq("in_stock", true).like("name", `${tag}%`);
  check("catalog query returns only in-stock items", cat.length === 1 && cat[0].id === p1.data.id);

  // --- place_order
  const anonOrder = await anon.rpc("place_order", { p_items: [{ product_id: p1.data.id, quantity: 1 }] });
  check("anonymous visitor cannot place an order", !!anonOrder.error);
  const oos = await A.c.rpc("place_order", { p_items: [{ product_id: p2.data.id, quantity: 1 }] });
  check("ordering an out-of-stock item is rejected", !!oos.error, oos.error?.message);
  const bad = await A.c.rpc("place_order", { p_items: [{ product_id: p1.data.id, quantity: 1000 }] });
  check("absurd quantity is rejected", !!bad.error);
  const empty = await A.c.rpc("place_order", { p_items: [] });
  check("empty basket is rejected", !!empty.error);
  const tamper = await A.c.rpc("place_order", {
    p_items: [{ product_id: p1.data.id, quantity: 2, price: 0.01 }, { product_id: p1.data.id, quantity: 1 }],
    p_notes: "  test note  ",
  });
  check("customer can place an order", !tamper.error, tamper.error?.message);
  const order = tamper.data;
  const charge = Number(store.service_charge) || 0;
  check(`order uses database price, merges duplicate lines (3 × 1.50 + ${charge.toFixed(2)} service charge)`,
    Math.abs(Number(order.total) - (4.5 + charge)) < 0.001 && Math.abs(Number(order.service_charge ?? 0) - charge) < 0.001, `total ${order.total}`);
  const chargeEdit = await A.c.from("orders").update({ service_charge: 0, total: 0 }).eq("id", order.id).select();
  check("customer cannot change the service charge or total", !!chargeEdit.error || chargeEdit.data.length === 0);
  check("new order status is 'placed' with customer's name", order.status === "placed" && order.customer_name === "ZZTEST alice");
  // --- gallery: staff may edit it, customers may not
  const custGallery = await A.c.from("stores").update({ gallery: [] }).eq("id", store.id).select();
  check("a customer cannot change the gallery", !!custGallery.error || custGallery.data.length === 0);
  const staffGallery = await staff.from("stores").update({ gallery: store.gallery }).eq("id", store.id).select("gallery");
  check("staff can save the gallery", !staffGallery.error && staffGallery.data?.length === 1, staffGallery.error?.message);

  const staffOrder = await staff.rpc("place_order", { p_items: [{ product_id: p1.data.id, quantity: 1 }] });
  check("staff account cannot place customer orders", !!staffOrder.error);
  const direct = await A.c.from("orders").insert({ customer_id: A.id, total: 0 }).select();
  check("customer cannot insert orders directly (bypassing checks)", !!direct.error);
  const directItem = await A.c.from("order_items").insert({ order_id: order.id, product_name: "x", quantity: 1, price_at_order: 0 }).select();
  check("customer cannot add items to an order directly", !!directItem.error);

  // --- order visibility
  const { data: bOrders } = await B.c.from("orders").select("id").eq("id", order.id);
  check("another customer cannot see the order", bOrders.length === 0);
  const { data: bItems } = await B.c.from("order_items").select("id").eq("order_id", order.id);
  check("another customer cannot see its items", bItems.length === 0);
  const { data: aOrders } = await A.c.from("orders").select("id, order_items(id)").eq("id", order.id);
  check("customer sees own order with items", aOrders.length === 1 && aOrders[0].order_items.length === 1);
  const { data: anonOrders } = await anon.from("orders").select("id");
  check("anonymous visitor sees no orders", (anonOrders ?? []).length === 0);
  const { data: sOrders } = await staff.from("orders").select("id").eq("id", order.id);
  check("staff can see the order", sOrders.length === 1);

  // --- status changes
  const cStatus = await A.c.from("orders").update({ status: "packed" }).eq("id", order.id).select();
  check("customer cannot mark own order packed", !!cStatus.error || cStatus.data.length === 0);
  const cTotal = await staff.from("orders").update({ total: 0 }).eq("id", order.id).select();
  check("even staff cannot rewrite an order total", !!cTotal.error);
  const skip = await staff.from("orders").update({ status: "collected" }).eq("id", order.id).select();
  check("status cannot skip placed → collected", !!skip.error);
  const packed = await staff.from("orders").update({ status: "packed" }).eq("id", order.id).select().single();
  check("staff can mark Packed & Ready (packed_at set)", packed.data?.status === "packed" && !!packed.data?.packed_at);
  const back = await staff.from("orders").update({ status: "placed" }).eq("id", order.id).select();
  check("status cannot move backwards", !!back.error);
  const { data: aView } = await A.c.from("orders").select("status").eq("id", order.id).single();
  check("customer sees the new status", aView.status === "packed");

  // --- staff vs customer account data
  const { data: staffProfiles } = await staff.from("profiles").select("id").in("id", [A.id, B.id]);
  check("staff cannot read customer profiles", staffProfiles.length === 0);
  const { data: bProf } = await B.c.from("profiles").select("id").eq("id", A.id);
  check("a customer cannot read another customer's profile", bProf.length === 0);

  // --- 18+ flag is snapshotted on the order line
  const p3 = await staff.from("products").insert({ name: `${tag} Lager`, price: 5, category: "Beers, Wines & Cider", age_restricted: true, sku: `${tag}-SKU` }).select().single();
  createdProducts.push(p3.data.id);
  check("staff can save product code and 18+ flag", !p3.error && p3.data.age_restricted === true, p3.error?.message);
  const dupSku = await staff.from("products").insert({ name: `${tag} Dup`, price: 1, sku: `${tag}-SKU` }).select();
  check("product codes are unique", !!dupSku.error);
  const ageOrder = await A.c.rpc("place_order", { p_items: [{ product_id: p3.data.id, quantity: 1 }, { product_id: p1.data.id, quantity: 1 }] });
  const { data: ageItems } = await A.c.from("order_items").select("product_name, age_restricted").eq("order_id", ageOrder.data?.id);
  check("order lines record which items need ID", ageItems?.length === 2 && ageItems.find((i) => i.product_name.endsWith("Lager"))?.age_restricted === true && ageItems.find((i) => i.product_name.endsWith("Bread"))?.age_restricted === false);
  const flip = await A.c.from("products").update({ age_restricted: false }).eq("id", p3.data.id).select();
  check("customer cannot remove an 18+ flag", !!flip.error || flip.data.length === 0);

  // --- storage
  const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
  const cUp = await A.c.storage.from("product-images").upload(`${tag}-c.png`, blob, { contentType: "image/png" });
  check("customer cannot upload product images", !!cUp.error);
  const sUp = await staff.storage.from("product-images").upload(`${tag}-s.png`, blob, { contentType: "image/png" });
  check("staff can upload product images", !sUp.error, sUp.error?.message);
  if (!sUp.error) await admin.storage.from("product-images").remove([`${tag}-s.png`]);
} finally {
  // cleanup: orders cascade with users; then test products
  for (const id of createdUsers) await admin.auth.admin.deleteUser(id);
  if (createdProducts.length) await admin.from("products").delete().in("id", createdProducts);
}

console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll security checks passed.");
process.exit(failures ? 1 : 0);
