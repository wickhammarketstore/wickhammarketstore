// Cloudflare Pages Function: POST /api/cloudinary-sign (staff photo uploads). Logic in src/lib/cloudinary-sign.ts.
// Needs these in Cloudflare Pages → Settings → Variables and Secrets:
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY,
//   CLOUDINARY_API_SECRET (as a secret), CLOUDINARY_PRODUCT_FOLDER (e.g. "wickham/products").
import { handleSignRequest, type SignEnv } from "../../src/lib/cloudinary-sign";

export const onRequestPost = (ctx: { request: Request; env: SignEnv }) => handleSignRequest(ctx.request, ctx.env);
