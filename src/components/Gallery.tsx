"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cloudinaryImage } from "@/lib/format";

type Photo = { url: string; caption?: string };

/** Swipeable photo carousel (scroll-snap) with arrows and a full-screen viewer. */
export function Gallery({ photos }: { photos: Photo[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  // Which slide is in view (for the counter)
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => {
      const kids = Array.from(el.children) as HTMLElement[];
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = 0;
      kids.forEach((k, idx) => {
        if (Math.abs(k.offsetLeft + k.offsetWidth / 2 - mid) < Math.abs(kids[best].offsetLeft + kids[best].offsetWidth / 2 - mid)) best = idx;
      });
      setActive(best);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const scrollTo = useCallback((idx: number) => {
    const el = track.current;
    const kid = el?.children[Math.max(0, Math.min(photos.length - 1, idx))] as HTMLElement | undefined;
    if (el && kid) el.scrollTo({ left: kid.offsetLeft - (el.clientWidth - kid.offsetWidth) / 2, behavior: "smooth" });
  }, [photos.length]);

  return (
    <div className="carousel" aria-roledescription="carousel" aria-label="Photos of the shop">
      <div
        className="carousel-track"
        ref={track}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); scrollTo(active + 1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); scrollTo(active - 1); }
        }}
      >
        {photos.map((p, i) => (
          <button key={p.url} className="carousel-slide" onClick={() => setOpen(i)}
            aria-label={`${p.caption || "Photo"} (${i + 1} of ${photos.length}), open full screen`}>
            <img src={cloudinaryImage(p.url, { width: 720, height: 900, crop: "fill" })} alt={p.caption || ""} loading="lazy" draggable={false} />
            {p.caption ? <span className="gallery-caption">{p.caption}</span> : null}
          </button>
        ))}
      </div>
      <div className="carousel-controls">
        <button className="carousel-arrow" aria-label="Previous photo" onClick={() => scrollTo(active - 1)} disabled={active === 0}>‹</button>
        <span className="carousel-count" aria-live="polite">{active + 1} / {photos.length}</span>
        <button className="carousel-arrow" aria-label="Next photo" onClick={() => scrollTo(active + 1)} disabled={active === photos.length - 1}>›</button>
      </div>
      <Lightbox photos={photos} open={open} setOpen={setOpen} />
    </div>
  );
}

/** Full-screen photo viewer with previous/next, arrow keys and Escape. */
function Lightbox({ photos, open, setOpen }: { photos: Photo[]; open: number | null; setOpen: (f: (i: number | null) => number | null) => void }) {
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(() => null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % photos.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + photos.length) % photos.length));
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, photos.length, setOpen]);
  if (open === null) return null;
  // Rendered on <body> so the sticky header (and any animated parent) can't sit on top of it.
  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setOpen(() => null)}>
      <figure onClick={(e) => e.stopPropagation()}>
        <img src={cloudinaryImage(photos[open].url, { width: 1600 })} alt={photos[open].caption || ""} />
        {photos[open].caption ? <figcaption>{photos[open].caption}</figcaption> : null}
      </figure>
      <button className="lightbox-nav prev" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); setOpen((i) => ((i ?? 0) - 1 + photos.length) % photos.length); }}>‹</button>
      <button className="lightbox-nav next" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); setOpen((i) => ((i ?? 0) + 1) % photos.length); }}>›</button>
      <button className="lightbox-close" aria-label="Close" onClick={() => setOpen(() => null)}>×</button>
    </div>,
    document.body,
  );
}

/** All the shop's photos in a grid; tap one to see it full screen. */
export function GalleryGrid({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <div className="gallery-grid">
        {photos.map((p, i) => (
          <button key={p.url} className="gallery-tile" onClick={() => setOpen(i)} aria-label={`${p.caption || "Photo"}, open full screen`}>
            <img src={cloudinaryImage(p.url, { width: 640, height: 480, crop: "fill" })} alt={p.caption || ""} loading="lazy" decoding="async" />
            {p.caption ? <span className="gallery-tile-caption">{p.caption}</span> : null}
          </button>
        ))}
      </div>
      <Lightbox photos={photos} open={open} setOpen={setOpen} />
    </>
  );
}
