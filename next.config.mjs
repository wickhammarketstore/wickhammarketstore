import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

/**
 * Production builds are a fully static export (./out) served by Cloudflare Pages.
 * All data access happens in the browser through Supabase, protected by Row Level Security.
 * `next dev` runs without the export restriction so dynamic routes work locally.
 */
export default function config(phase) {
  /** @type {import('next').NextConfig} */
  const base = {
    reactStrictMode: true,
    images: { unoptimized: true },
    // Lets a phone on the same Wi-Fi open the dev server (npm run dev:phone), e.g. http://192.168.1.4:3000
    allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.trycloudflare.com"],
  };
  if (phase === PHASE_PRODUCTION_BUILD) {
    return { ...base, output: "export" };
  }
  // Dev only: also pick up *.dev.ts files (e.g. the local stand-in for the Cloudflare Pages Function
  // at /api/cloudinary-sign). Production builds ignore them.
  return { ...base, pageExtensions: ["tsx", "ts", "jsx", "js", "dev.ts"] };
}
