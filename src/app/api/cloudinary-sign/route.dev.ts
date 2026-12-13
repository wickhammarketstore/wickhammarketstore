// DEV ONLY (next dev): same endpoint as the Cloudflare Pages Function in functions/api/cloudinary-sign.ts.
// The ".dev.ts" extension is only picked up in development (see next.config.mjs), so the static
// production export never includes it.
import { handleSignRequest } from "@/lib/cloudinary-sign";

export async function POST(request: Request) {
  return handleSignRequest(request, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
    CLOUDINARY_PRODUCT_FOLDER: process.env.CLOUDINARY_PRODUCT_FOLDER,
  });
}
