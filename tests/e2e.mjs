#!/usr/bin/env node
/**
 * End-to-end browser check of the Verification checklist, with a customer and a
 * staff member in two separate browser sessions side by side.
 *
 *   BASE_URL=http://localhost:3000 node tests/e2e.mjs          (default)
 *   BASE_URL=https://wickhammarketstore.co.uk node tests/e2e.mjs
 *
 * Creates test products/customers prefixed "ZZE2E" and removes them afterwards.
 * Needs .env.local (Supabase keys + TEST_STAFF_EMAIL / TEST_STAFF_PASSWORD).
 */
import { readFileSync, existsSync } from "node:fs";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const HEADED = process.env.HEADED === "1";
const T = 20_000;
const tag = `ZZE2E${Date.now().toString().slice(-6)}`;
const APPLES = `${tag} Apples`;
const PEARS = `${tag} Pears`;
const customer = { name: `${tag} Customer`, email: `${tag.toLowerCase()}@wickham-test.invalid`, password: "Passw0rd!e2e" };
const staffCreds = { email: process.env.TEST_STAFF_EMAIL, password: process.env.TEST_STAFF_PASSWORD };
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let failures = 0;
async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    console.log(`PASS  ${name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    failures++;
    console.log(`FAIL  ${name}\n      ${String(e.message || e).split("\n")[0]}`);
  }
}

const browser = await chromium.launch({ headless: !HEADED });
const staffCtx = await browser.newContext();
const custCtx = await browser.newContext();
const staff = await staffCtx.newPage();
const cust = await custCtx.newPage();
const pageErrors = [];
for (const [who, p] of [["staff", staff], ["customer", cust]]) {
  p.on("pageerror", (e) => pageErrors.push(`${who}: ${e.message}`));
}
const card = (page, name) => page.locator('[data-testid="catalog"] article', { hasText: name });
// Search like a customer would, so the test products show even when a category is long.
const search = (page) => page.fill('input[type="search"]', tag);
let orderNumber = null;

try {
  console.log(`Testing ${BASE}\n`);

  await step("HTTPS / site loads with store branding from the config row", async () => {
    await cust.goto(BASE + "/");
    const { data: store } = await admin.from("stores").select("name").single();
    await cust.locator(".brand-name", { hasText: store.name }).waitFor({ timeout: T });
    if (BASE.startsWith("https://") && !cust.url().startsWith("https://")) throw new Error("not served over HTTPS");
  });

  await step("Signed-out home is a landing page with create-account and sign-in options", async () => {
    // Account links live in the header and the closing band (not on every hero slide).
    await cust.locator('.fresh-hero').waitFor({ timeout: T });
    await cust.locator('a[href="/signup"]:has-text("Create an account")').first().waitFor({ timeout: T });
    await cust.locator('header a[href="/login"]').first().waitFor({ timeout: T });
    if ((await cust.locator('[data-testid="catalog"]').count()) !== 0) throw new Error("catalog shown on landing page");
    await cust.goto(BASE + "/shop");
    await search(cust);
  });

  await step("Staff can sign in to the admin portal", async () => {
    await staff.goto(BASE + "/admin/login");
    await staff.fill("#email", staffCreds.email);
    await staff.fill("#password", staffCreds.password);
    await staff.click('button:has-text("Sign in")');
    await staff.waitForURL(/\/admin$/, { timeout: T });
    await staff.locator("h1", { hasText: "Orders" }).waitFor({ timeout: T });
  });

  await step("Staff can add products (with price, category, description)", async () => {
    await staff.goto(BASE + "/admin/products");
    for (const [name, price] of [[APPLES, "2.40"], [PEARS, "1.10"]]) {
      await staff.click('button:has-text("+ Add product")');
      await staff.fill("#pf-name", name);
      await staff.fill("#pf-price", price);
      await staff.selectOption("#pf-cat", { index: 1 });
      await staff.fill("#pf-desc", "Test product");
      await staff.click('.modal button:has-text("Add product")');
      await staff.locator(".modal").waitFor({ state: "detached", timeout: T });
      await staff.locator("tr", { hasText: name }).waitFor({ timeout: T });
    }
  });

  await step("Both new products appear in the customer catalog without a reload", async () => {
    await card(cust, APPLES).waitFor({ timeout: T });
    await card(cust, PEARS).waitFor({ timeout: T });
  });

  await step("A new customer can sign up and is signed in", async () => {
    await cust.goto(BASE + "/signup");
    await cust.fill("#name", customer.name);
    await cust.fill("#email", customer.email);
    await cust.fill("#password", customer.password);
    await cust.click('button:has-text("Create account")');
    await cust.waitForURL(BASE + "/", { timeout: T });
    await cust.locator('.site-header a:has-text("My orders")').waitFor({ timeout: T });
  });

  await step("Signed-in home shows the welcome card, basket hero and category cards", async () => {
    await cust.locator(".fresh-hero, .cover").first().waitFor({ timeout: T });
    await cust.locator(".hc-hello, .cover h1", { hasText: "Welcome back" }).first().waitFor({ timeout: T });
    await cust.locator(".cat-card, .category-tile").first().waitFor({ timeout: T });
  });

  await step("Signed-in home links to the Why shop local page", async () => {
    await cust.click(".why-card, .why-promo");
    await cust.waitForURL(/\/why-shop-local$/, { timeout: T });
    await cust.locator("h1", { hasText: "Why shop local?" }).waitFor({ timeout: T });
    await cust.locator(".why-row").first().waitFor({ timeout: T });
  });

  await step("The customer can sign out and log back in", async () => {
    await cust.click('button:visible:has-text("Sign out")');
    await cust.locator('.site-header a:has-text("Sign in")').waitFor({ timeout: T });
    await cust.goto(BASE + "/login");
    await cust.fill("#email", customer.email);
    await cust.fill("#password", customer.password);
    await cust.click('form button:has-text("Sign in")');
    await cust.waitForURL(BASE + "/", { timeout: T });
    await cust.locator('.site-header a:has-text("My orders")').waitFor({ timeout: T });
  });

  await step("Marking a product out of stock removes it from the open catalog instantly", async () => {
    await cust.goto(BASE + "/shop");
    await search(cust);
    await card(cust, PEARS).waitFor({ timeout: T });
    const row = staff.locator("tr", { hasText: PEARS });
    await row.locator(".switch").click();
    await row.locator("text=Out of stock").waitFor({ timeout: T });
    await card(cust, PEARS).waitFor({ state: "detached", timeout: T }); // no reload on the customer side
    await card(cust, APPLES).waitFor({ timeout: T });
  });

  await step("The catalog only shows in-stock products (also after a fresh load)", async () => {
    await cust.reload();
    await search(cust);
    await card(cust, APPLES).waitFor({ timeout: T });
    if ((await card(cust, PEARS).count()) !== 0) throw new Error("out-of-stock product visible");
    const { data: outOfStock } = await admin.from("products").select("name").eq("in_stock", false);
    for (const p of outOfStock) {
      if ((await card(cust, p.name).count()) !== 0) throw new Error(`out-of-stock "${p.name}" visible`);
    }
  });

  await step("Staff dashboard is open and live before the order is placed", async () => {
    await staff.goto(BASE + "/admin");
    await staff.locator(".live.on").waitFor({ timeout: T });
  });

  await step("Customer adds items to the basket and places an order with no payment step", async () => {
    await card(cust, APPLES).locator('button:has-text("Add")').click();
    await card(cust, APPLES).locator('button[aria-label^="One more"]').click();
    await cust.locator(".cart-link .badge", { hasText: "2" }).waitFor({ timeout: T });
    // un-select works from the shop: − takes one off, + puts it back
    await card(cust, APPLES).locator('button[aria-label^="One fewer"]').click();
    await cust.locator(".cart-link .badge", { hasText: "1" }).waitFor({ timeout: T });
    await card(cust, APPLES).locator('button[aria-label^="One more"]').click();
    await cust.locator(".cart-link .badge", { hasText: "2" }).waitFor({ timeout: T });
    await cust.click(".cart-link");
    await cust.locator("td", { hasText: APPLES }).waitFor({ timeout: T });
    await cust.click('a:has-text("Checkout")');
    await cust.waitForURL(/\/checkout$/, { timeout: T });
    if ((await cust.locator('input[autocomplete*="cc-"], input[name*="card" i]').count()) > 0) {
      throw new Error("checkout asks for payment details");
    }
    await cust.fill("#notes", "E2E test order");
    if (await cust.locator(".slide-knob").count()) {
      // Swipe-to-order: a short drag that's let go early must NOT place the order
      const k = await cust.locator(".slide-knob").boundingBox();
      await cust.mouse.move(k.x + 20, k.y + 20); await cust.mouse.down();
      await cust.mouse.move(k.x + 70, k.y + 20, { steps: 5 }); await cust.mouse.up();
      await cust.waitForTimeout(1000);
      if (!cust.url().endsWith("/checkout")) throw new Error("a short drag placed the order");
    }
    await cust.click('button:has-text("Place order")');
    await cust.waitForURL(/\/orders\?placed=\d+/, { timeout: T });
    orderNumber = new URL(cust.url()).searchParams.get("placed");
    const section = cust.locator(`[data-order-number="${orderNumber}"]`);
    await section.waitFor({ timeout: T });
    if ((await section.getAttribute("data-status")) !== "placed") throw new Error("status is not placed");
    await section.locator("text=2 × " + APPLES).waitFor({ timeout: T });
  });

  await step("The new order appears on the staff dashboard immediately (no refresh)", async () => {
    await staff.locator(`[data-testid="admin-orders"] [data-order-number="${orderNumber}"]`).waitFor({ timeout: T });
  });

  await step("Marking 'Packed & Ready' updates the customer's open order page live", async () => {
    await cust.locator(".live.on").waitFor({ timeout: T });
    await staff.click(`[data-testid="admin-orders"] [data-order-number="${orderNumber}"]`);
    await staff.waitForURL(/\/admin\/orders\/[0-9a-f-]{36}$/, { timeout: T });
    await staff.locator(`[data-order-number="${orderNumber}"]`).waitFor({ timeout: T });
    await staff.locator("text=E2E test order").waitFor({ timeout: T });
    await staff.click('button:has-text("Mark Packed & Ready")');
    await staff.locator('button:has-text("Mark Collected")').waitFor({ timeout: T });
    await cust.locator(`[data-order-number="${orderNumber}"][data-status="packed"]`).waitFor({ timeout: T });
    await cust.locator("text=packed and ready to collect").waitFor({ timeout: T });
  });

  await step("Order detail page works when opened directly by URL", async () => {
    const url = staff.url();
    await staff.goto(BASE + "/admin");
    await staff.goto(url);
    await staff.locator(`[data-order-number="${orderNumber}"][data-status="packed"]`).waitFor({ timeout: T });
  });

  await step("Staff can mark the order Collected", async () => {
    await staff.click('button:has-text("Mark Collected")');
    await staff.locator(`[data-status="collected"]`).waitFor({ timeout: T });
    await cust.locator(`[data-order-number="${orderNumber}"][data-status="collected"]`).waitFor({ timeout: T });
  });

  await step("Staff open a customer's card and see their details and every order", async () => {
    await staff.goto(BASE + "/admin/customers");
    await staff.fill('input[type="search"]', customer.email);
    await staff.locator(".cust-card", { hasText: customer.name }).click();
    await staff.waitForURL(/\/admin\/customer\/?\?id=/, { timeout: T });
    await staff.locator(".cust-profile h1", { hasText: customer.name }).waitFor({ timeout: T });
    await staff.locator(".cust-order", { hasText: "Order #" }).first().waitFor({ timeout: T });
    await staff.locator(".cust-items", { hasText: "Apples" }).first().waitFor({ timeout: T });
  });

  await step("Staff products open as category tiles", async () => {
    await staff.goto(BASE + "/admin/products");
    await staff.locator(".admin-cat-tiles .cat-card").first().click();
    await staff.locator("[data-testid=admin-products] tr").nth(1).waitFor({ timeout: T });
  });

  await step("A customer login cannot reach /admin routes", async () => {
    for (const path of ["/admin", "/admin/products"]) {
      await cust.goto(BASE + path);
      await cust.waitForURL(BASE + "/", { timeout: T });
    }
    if ((await cust.locator("text=Mark Packed").count()) !== 0) throw new Error("admin UI rendered");
  });

  await step("Customer credentials are refused on the staff login", async () => {
    const p = await browser.newPage();
    await p.goto(BASE + "/admin/login");
    await p.fill("#email", customer.email);
    await p.fill("#password", customer.password);
    await p.click('button:has-text("Sign in")');
    await p.locator("text=does not have staff access").waitFor({ timeout: T });
    await p.close();
  });

  await step("A staff login cannot reach customer account pages", async () => {
    for (const path of ["/orders", "/checkout"]) {
      await staff.goto(BASE + path);
      await staff.waitForURL(/\/admin$/, { timeout: T });
    }
    if ((await staff.locator("h1", { hasText: "My orders" }).count()) !== 0) throw new Error("customer page rendered");
  });

  await step("Staff credentials are refused on the customer login", async () => {
    const p = await browser.newPage();
    await p.goto(BASE + "/login");
    await p.fill("#email", staffCreds.email);
    await p.fill("#password", staffCreds.password);
    await p.click('form button:has-text("Sign in")');
    await p.locator("text=This is a staff account").waitFor({ timeout: T });
    await p.close();
  });

  await step("Signed-out visitors are sent to sign in for orders/checkout/admin", async () => {
    const p = await browser.newPage();
    await p.goto(BASE + "/orders");
    await p.waitForURL(/\/login\?next=%2Forders/, { timeout: T });
    await p.goto(BASE + "/admin/products");
    await p.waitForURL(/\/admin\/login$/, { timeout: T });
    await p.close();
  });

  await step("No uncaught JavaScript errors in either session", async () => {
    if (pageErrors.length) throw new Error(pageErrors.join(" | "));
  });
} finally {
  await browser.close();
  // cleanup test data
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  // Also sweeps leftovers from earlier runs that were stopped before reaching this block.
  for (const u of users.users.filter((u) => u.email?.startsWith("zze2e"))) await admin.auth.admin.deleteUser(u.id);
  await admin.from("products").delete().like("name", "ZZE2E%");
}

console.log(failures ? `\n${failures} step(s) FAILED` : "\nAll end-to-end checks passed.");
process.exit(failures ? 1 : 0);
