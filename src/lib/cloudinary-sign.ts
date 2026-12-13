/**
 * Server side of staff photo uploads: checks the caller is a signed-in STAFF user (via Supabase),
 * then signs one Cloudinary upload. The Cloudinary secret never reaches the browser.
 *
 * Used by the Cloudflare Worker (worker/index.ts) in production and by a
 * dev-only Next route locally. Uses only Web APIs (fetch, crypto.subtle), so it runs in both.
 */
export interface SignEnv {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
  /** Folder for product photos, e.g. "wickham/products" */
  CLOUDINARY_PRODUCT_FOLDER?: string;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function sha1Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function handleSignRequest(request: Request, env: SignEnv): Promise<Response> {
  if (request.method !== "POST") return json(405, { error: "Use POST" });
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = env;
  if (!url || !anon || !cloud || !key || !secret) return json(500, { error: "Photo uploads are not configured on the server." });

  const auth = request.headers.get("authorization") ?? "";
  if (!/^Bearer\s+\S+/.test(auth)) return json(401, { error: "Please sign in." });

  // 1. Who is calling? (Supabase validates the session token)
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, authorization: auth } });
  if (!who.ok) return json(401, { error: "Your session has expired. Please sign in again." });
  const user = (await who.json()) as { id?: string };
  if (!user.id) return json(401, { error: "Please sign in." });

  // 2. Are they staff? (read with their own token, so row-level security applies)
  const prof = await fetch(`${url}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(user.id)}`, { headers: { apikey: anon, authorization: auth } });
  const rows = prof.ok ? ((await prof.json()) as { role?: string }[]) : [];
  if (rows[0]?.role !== "staff") return json(403, { error: "Only staff can upload photos." });

  // 3. Sign exactly one upload, into the product folder or (kind "gallery") the gallery folder next to it
  let body: { public_id?: string; kind?: string } = {};
  try { body = await request.json(); } catch { /* no body: random name */ }
  const products = (env.CLOUDINARY_PRODUCT_FOLDER || "products").replace(/[^a-zA-Z0-9/_-]/g, "");
  const folder = body.kind === "gallery" ? products.replace(/[^/]*$/, "gallery") : products;
  const publicId = (body.public_id || crypto.randomUUID()).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 80) || crypto.randomUUID();
  const params: Record<string, string> = { folder, overwrite: "true", public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  const signature = await sha1Hex(toSign + secret);
  return json(200, { ...params, signature, api_key: key, cloud_name: cloud });
}
