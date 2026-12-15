// Supabase Edge Function: "a new order came in". Called by the database (trigger
// public.alert_new_order, via pg_net) once an order is committed. The request carries everything
// needed: the order, its items, the shop's alert email(s) and the staff push subscriptions, so
// this function needs no database key. It sends:
//   - a push notification to every subscribed staff device (phones, tablets, PCs), and
//   - an email to the shop's alert address(es), if RESEND_API_KEY is set.
// Dead push subscriptions (404/410) are removed through public.prune_push_subscriptions.
//
// Secrets (supabase secrets set ...): ORDER_ALERT_SECRET (same value as the vault secret
// "order_alert_secret"), VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, SITE_URL,
// and optionally RESEND_API_KEY, ALERT_FROM.
// Deploy: supabase functions deploy order-alert --no-verify-jwt --use-api

import { sendPush, type PushSubscriptionKeys } from "./webpush.ts";

type Item = { product_name: string; quantity: number; price_at_order: number; age_restricted: boolean };
type Body = {
  kind: "order" | "test";
  order?: { id: string; order_number: number; customer_name: string | null; customer_phone: string | null; notes: string | null; total: number; service_charge: number | null; created_at: string };
  items?: Item[];
  store?: { name: string; alert_emails: string | null; currency: string | null; locale: string | null };
  subscriptions?: PushSubscriptionKeys[];
};

const env = (k: string) => Deno.env.get(k) ?? "";

function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

Deno.serve(async (req) => {
  if (req.method !== "POST" || !safeEqual(req.headers.get("x-alert-secret") ?? "", env("ORDER_ALERT_SECRET"))) {
    return new Response("Not allowed", { status: 401 });
  }
  const body = (await req.json()) as Body;
  const site = env("SITE_URL").replace(/\/$/, "");
  const store = body.store;
  const money = (n: number) => {
    try {
      return new Intl.NumberFormat(store?.locale || "en-GB", { style: "currency", currency: store?.currency || "GBP" }).format(Number(n));
    } catch {
      return `£${Number(n).toFixed(2)}`;
    }
  };

  const o = body.order;
  const items = body.items ?? [];
  const count = items.reduce((n, i) => n + i.quantity, 0);
  const has18 = items.some((i) => i.age_restricted);
  const push =
    body.kind === "test" || !o
      ? { title: "Test alert ✓", body: "Order notifications are working on this device.", url: `${site}/admin`, tag: "test-alert" }
      : {
          title: `New order #${o.order_number}`,
          body: `${o.customer_name || "Customer"} · ${count} item${count === 1 ? "" : "s"} · ${money(o.total)}${has18 ? " · 18+" : ""}`,
          url: `${site}/admin/orders/${o.id}`,
          tag: `order-${o.id}`,
        };

  const vapid = { publicKey: env("VAPID_PUBLIC_KEY"), privateKey: env("VAPID_PRIVATE_KEY"), subject: env("VAPID_SUBJECT") || "mailto:orders@example.com" };
  const subs = body.subscriptions ?? [];
  const results = await Promise.all(
    subs.map((s) =>
      sendPush(s, push, vapid).then(
        (status) => ({ endpoint: s.endpoint, status }),
        (e) => ({ endpoint: s.endpoint, status: 0, error: String(e) }),
      ),
    ),
  );
  const gone = results.filter((r) => r.status === 404 || r.status === 410).map((r) => r.endpoint);
  if (gone.length) {
    await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/prune_push_subscriptions`, {
      method: "POST",
      headers: { apikey: env("SUPABASE_ANON_KEY"), "Content-Type": "application/json" },
      body: JSON.stringify({ p_secret: env("ORDER_ALERT_SECRET"), p_endpoints: gone }),
    }).catch(() => {});
  }

  // Email (orders only, not tests).
  let email: string | number = "skipped";
  const to = (store?.alert_emails ?? "").split(/[,;\s]+/).filter((e) => e.includes("@"));
  if (body.kind === "order" && o && to.length && env("RESEND_API_KEY")) {
    const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(o.created_at));
    const rows = items
      .map((i) => `<tr><td style="padding:4px 8px">${i.quantity} ×</td><td style="padding:4px 8px">${esc(i.product_name)}${i.age_restricted ? " <b>(18+)</b>" : ""}</td><td style="padding:4px 8px;text-align:right">${money(i.price_at_order * i.quantity)}</td></tr>`)
      .join("");
    const html = `<div style="font-family:Arial,sans-serif;color:#2a1d1f;max-width:560px">
<h2 style="color:#6b1626;margin:0 0 4px">New order #${o.order_number}</h2>
<p style="margin:0 0 12px;color:#6e6258">${esc(when)} · ${esc(store?.name)}</p>
<p style="margin:0 0 12px"><b>${esc(o.customer_name || "Customer")}</b>${o.customer_phone ? ` · ${esc(o.customer_phone)}` : ""}</p>
${o.notes ? `<p style="margin:0 0 12px;padding:8px;background:#fbf6e8;border-radius:6px">Note: ${esc(o.notes)}</p>` : ""}
<table style="border-collapse:collapse;width:100%;font-size:14px">${rows}
${Number(o.service_charge) ? `<tr><td></td><td style="padding:4px 8px">Service charge</td><td style="padding:4px 8px;text-align:right">${money(Number(o.service_charge))}</td></tr>` : ""}
<tr><td></td><td style="padding:8px;font-weight:bold">Total</td><td style="padding:8px;text-align:right;font-weight:bold">${money(o.total)}</td></tr></table>
${has18 ? `<p style="color:#b42318"><b>Contains 18+ items: check ID at collection.</b></p>` : ""}
<p style="margin-top:16px"><a href="${push.url}" style="background:#6b1626;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Open order</a></p></div>`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env("ALERT_FROM") || `${store?.name ?? "Shop"} orders <onboarding@resend.dev>`,
        to,
        subject: `New order #${o.order_number}: ${o.customer_name || "Customer"}, ${money(o.total)}`,
        html,
      }),
    }).catch(() => null);
    email = res?.status ?? 0;
  }

  return Response.json({ push: results.map((r) => r.status), removed: gone.length, email });
});
