"use client";

import { supabase } from "./supabase";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Upload a product photo to Cloudinary. The server (/api/cloudinary-sign) checks the user is staff and
 * signs the upload; the file then goes straight from the browser to Cloudinary. Returns the image URL.
 * `name` (e.g. the Booker code) becomes the photo's name, so re-uploading replaces the old photo.
 */
export async function uploadProductPhoto(file: File, name?: string, kind: "product" | "gallery" = "product"): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file (JPG, PNG or WebP).");
  if (file.size > MAX_BYTES) throw new Error("That photo is over 5 MB. Please choose a smaller one.");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in again.");

  const signRes = await fetch("/api/cloudinary-sign", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ public_id: name || undefined, kind }),
  });
  const signed = await signRes.json().catch(() => ({}));
  if (!signRes.ok) throw new Error(signed.error || `Upload not allowed (${signRes.status}).`);

  const form = new FormData();
  form.append("file", file);
  for (const k of ["folder", "overwrite", "public_id", "timestamp", "signature", "api_key"]) form.append(k, signed[k]);
  const up = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloud_name}/image/upload`, { method: "POST", body: form });
  const out = await up.json().catch(() => ({}));
  if (!up.ok) throw new Error(out.error?.message || `Upload failed (${up.status}).`);
  return out.secure_url as string;
}
