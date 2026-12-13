#!/usr/bin/env node
/**
 * Phone checks (iPhone 14 viewport): no sideways overflow, tab bar navigation, add-to-basket from
 * product cards, the floating basket bar, and the Gallery tab.
 *
 *   BASE_URL=http://localhost:3000 node tests/mobile.mjs
 */
import { chromium, devices } from "playwright";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const T = 20_000;
let failures = 0;
async function step(name, fn) {
  try { await fn(); console.log(`PASS  ${name}`); }
  catch (e) { failures++; console.log(`FAIL  ${name}\n      ${String(e.message || e).split("\n")[0]}`); }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 14"] });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));

try {
  for (const path of ["/", "/shop", "/cart", "/login", "/signup", "/why-shop-local"]) {
    await step(`${path} fits the phone screen (no sideways scrolling)`, async () => {
      await p.goto(BASE + path);
      await p.waitForTimeout(2500);
      const { doc, vw } = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: window.innerWidth }));
      if (doc > vw + 1) throw new Error(`page is ${doc}px wide on a ${vw}px screen`);
    });
  }

  await step("Tab bar is shown and navigates to Shop", async () => {
    await p.goto(BASE + "/");
    await p.locator(".tabbar").waitFor({ timeout: T });
    await p.click('.tabbar a:has-text("Shop")');
    await p.waitForURL(/\/shop$/, { timeout: T });
    await p.locator(".pcard").first().waitFor({ timeout: T });
  });

  await step("Adding from a product card updates the Basket tab (no floating bar on phones)", async () => {
    await p.locator(".pcard .add-round").first().click();
    await p.locator(".tabbar .tab-badge", { hasText: "1" }).waitFor({ timeout: T });
    if (await p.locator(".basket-bar").isVisible().catch(() => false)) throw new Error("floating basket bar should be hidden on phones");
  });

  await step("The card's − takes it back out of the basket", async () => {
    await p.locator('.pcard button[aria-label^="Remove"]').first().click();
    await p.locator(".tabbar .tab-badge").waitFor({ state: "detached", timeout: T });
  });

  await step("Shop lists every category as a card that opens its own page; search shows results full width", async () => {
    await p.goto(BASE + "/shop");
    await p.locator(".shop-v2 .cat-card").first().click();
    await p.waitForURL(/\/category\/?\?c=/, { timeout: T });
    await p.locator(".catpage-grid .pcard").first().waitFor({ timeout: T });
    await p.goto(BASE + "/shop");
    await p.fill('input[type="search"]', "milk");
    await p.locator('[data-testid="catalog"] .pcard').first().waitFor({ timeout: T });
  });

  await step("Phone home follows the design: intro, hero, services, category cards, shop photos, Find us", async () => {
    await p.goto(BASE + "/");
    const order = [".store-intro", ".fresh-hero", ".services-band", ".cat-card", ".shop-photo", "#find-us", ".cta-band"];
    for (const s of order) await p.locator(s).first().waitFor({ state: "attached", timeout: T });
    const ys = [];
    for (const s of order) ys.push(await p.locator(s).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY));
    if (ys.some((y, i) => i && y <= ys[i - 1])) throw new Error("blocks out of order: " + ys.join(", "));
    if (await p.locator(".fresh-panel").first().isVisible()) throw new Error("category panels showing on a phone");
  });

  await step("Gallery tab opens the photo grid, and a photo opens full screen", async () => {
    await p.goto(BASE + "/");
    await p.click('.tabbar a[href="/gallery"]');
    await p.waitForURL(/\/gallery\/?$/, { timeout: T });
    await p.locator(".gallery-tile").first().click();
    await p.locator(".lightbox img").waitFor({ timeout: T });
    await p.click(".lightbox-close");
  });

  await step("A home category card opens that category's own full-width page", async () => {
    await p.goto(BASE + "/");
    await p.locator(".cat-card").first().click();
    await p.waitForURL(/\/category\/?\?c=/, { timeout: T });
    await p.locator(".catpage-grid .pcard").first().waitFor({ timeout: T });
    if (await p.locator(".cat-pills").count()) throw new Error("side category list is showing");
    const w = await p.locator(".catpage-grid").evaluate((el) => el.getBoundingClientRect().width);
    if (w < 330) throw new Error("product grid is only " + w + "px wide");
  });

  await step("No uncaught JavaScript errors", async () => {
    if (errors.length) throw new Error(errors.join(" | "));
  });
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} phone check(s) FAILED` : "\nAll phone checks passed.");
process.exit(failures ? 1 : 0);
