"use client";

import { useStore, usePageTitle } from "@/lib/store-config";
import { GalleryGrid } from "@/components/Gallery";

/** Photos of the shop, for everyone (signed in or not, customers and staff). */
export default function GalleryPage() {
  usePageTitle("Gallery");
  const { store } = useStore();
  if (!store) return null;
  const photos = store.gallery ?? [];
  return (
    <div className="container gallery-page">
      <div className="home-head">
        <h1>Gallery</h1>
        <span className="home-aside">{photos.length} photos</span>
      </div>
      <p className="muted">Inside and outside {store.name}.</p>
      {photos.length ? <GalleryGrid photos={photos} /> : <p>No photos yet.</p>}
    </div>
  );
}
