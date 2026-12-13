import type { Store } from "./types";

export function formatMoney(store: Store | null, amount: number | string): string {
  const n = typeof amount === "string" ? Number(amount) : amount;
  try {
    return new Intl.NumberFormat(store?.locale || undefined, {
      style: "currency",
      currency: store?.currency || "GBP",
    }).format(n);
  } catch {
    return n.toFixed(2);
  }
}

export function formatDateTime(store: Store | null, iso: string): string {
  try {
    return new Intl.DateTimeFormat(store?.locale || undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Pick black or white text for legibility on a given hex background. */
export function readableInk(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#ffffff";
  const v = parseInt(m[1], 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((v >> 16) & 255) + 0.7152 * lin((v >> 8) & 255) + 0.0722 * lin(v & 255);
  return L > 0.4 ? "#111111" : "#ffffff";
}

/**
 * Size-appropriate image URL. Cloudinary URLs get on-the-fly resizing and automatic
 * format/quality (small WebP/AVIF); any other URL is returned unchanged.
 *   crop "limit": fit within width/height, never upscale (default)
 *   crop "fill":  fill exactly width x height, cropping around the interesting part
 */
export function cloudinaryImage(
  url: string,
  opts: { width: number; height?: number; crop?: "limit" | "fill"; effect?: string },
): string {
  const marker = "/image/upload/";
  if (!url.includes("res.cloudinary.com") || !url.includes(marker)) return url;
  const [base, rest] = url.split(marker);
  if (/^(c_|w_|h_|f_|q_|t_|e_)/.test(rest)) return url; // already transformed
  const t = [
    opts.crop === "fill" ? "c_fill,g_auto" : "c_limit",
    `w_${opts.width}`,
    opts.height ? `h_${opts.height}` : null,
    opts.effect ?? null,
    "f_auto,q_auto",
  ].filter(Boolean).join(",");
  return `${base}${marker}${t}/${rest}`;
}

/**
 * Product pack shot: supplier photos often carry a thin frame line on the edges, so shave 3%,
 * trim the plain background, then pad back to a square on white (white blends into the card).
 */
export function productImage(url: string, width: number, edges: "normal" | "tight" = "normal"): string {
  const marker = "/image/upload/";
  if (!url.includes("res.cloudinary.com") || !url.includes(marker)) return url;
  const [base, rest] = url.split(marker);
  if (/^(c_|w_|h_|f_|q_|t_|e_)/.test(rest)) return url;
  const crop = edges === "tight" ? "c_crop,w_0.92,h_0.92,g_center" : "c_crop,w_0.97,h_0.97,g_north_west";
  return `${base}${marker}${crop}/e_trim:20/c_pad,w_${width},h_${width},b_white/f_auto,q_auto/${rest}`;
}

/** A category's own page (full-width product list). */
export function categoryHref(category: string): string {
  return `/category?c=${encodeURIComponent(category)}`;
}
