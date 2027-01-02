"use client";

import { supabase } from "./supabase";

const MAX_BYTES = 5 * 1024 * 1024;

/** Ask the server to sign one upload (it checks the user is staff). */
async function signUpload(name: string | undefined, kind: "product" | "gallery") {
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
  return signed as Record<string, string>;
}

/** Send a file, or a picture's web address for Cloudinary to fetch itself, to Cloudinary. */
async function sendToCloudinary(file: File | string, name: string | undefined, kind: "product" | "gallery"): Promise<string> {
  const signed = await signUpload(name, kind);
  const form = new FormData();
  form.append("file", file);
  for (const k of ["folder", "overwrite", "public_id", "timestamp", "signature", "api_key"]) form.append(k, signed[k]);
  const up = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloud_name}/image/upload`, { method: "POST", body: form });
  const out = await up.json().catch(() => ({}));
  if (!up.ok) {
    const msg: string = out.error?.message || "";
    if (typeof file === "string" && /invalid image|resource not found|error in loading|unsupported/i.test(msg)) {
      throw new Error("That link isn't a picture. Open the image itself, then copy the image address (press and hold the picture, or right-click it, and choose \"Copy image address\").");
    }
    throw new Error(msg || `Upload failed (${up.status}).`);
  }
  return out.secure_url as string;
}

/**
 * Upload a product photo to Cloudinary. The server (/api/cloudinary-sign) checks the user is staff and
 * signs the upload; the file then goes straight from the browser to Cloudinary. Returns the image URL.
 * `name` (e.g. the Booker code) becomes the photo's name, so re-uploading replaces the old photo.
 */
export async function uploadProductPhoto(file: File, name?: string, kind: "product" | "gallery" = "product"): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file (JPG, PNG or WebP).");
  if (file.size > MAX_BYTES) throw new Error("That photo is over 5 MB. Please choose a smaller one.");
  return sendToCloudinary(file, name, kind);
}

/**
 * A pasted picture link: checked, then copied into the shop's own Cloudinary so it can't break later
 * (other websites often block or remove their pictures). Links already on Cloudinary are kept as they are.
 */
export async function importPhotoLink(link: string, name?: string): Promise<string> {
  const url = imageLink(link);
  if (/(^|\.)res\.cloudinary\.com$/i.test(new URL(url).hostname)) return url;
  return sendToCloudinary(url, name, "product");
}

/**
 * Turns what people paste into a direct picture address, or explains what to do instead.
 * Google Images result links carry the real picture address inside them; share and search pages don't.
 */
export function imageLink(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new Error("That doesn't look like a web link. It should start with https://");
  }
  if (!/^https?:$/.test(u.protocol)) throw new Error("That doesn't look like a web link. It should start with https://");
  const host = u.hostname.toLowerCase();
  const inner = u.searchParams.get("imgurl") || u.searchParams.get("mediaurl");
  if (inner && /^https?:\/\//.test(inner)) return inner;
  if (/(^|\.)(share\.google|google\.[a-z.]+|goo\.gl|bing\.com|lens\.google)$/.test(host) || host === "share.google") {
    throw new Error("That's a link to a Google page, not to the picture. Open the picture, press and hold it (or right-click it) and choose \"Copy image address\", then paste that here. Or save the picture and upload it with Choose file.");
  }
  return u.toString();
}
