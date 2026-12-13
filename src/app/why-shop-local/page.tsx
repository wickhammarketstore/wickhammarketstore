"use client";

import Link from "next/link";
import { useStore, usePageTitle } from "@/lib/store-config";
import { useAuth } from "@/lib/auth";
import { cloudinaryImage } from "@/lib/format";

/** Why shopping locally (and with click & collect) is worth it. Content comes from the store config. */
export default function WhyShopLocalPage() {
  usePageTitle("Why shop local");
  const { store } = useStore();
  const { user, role } = useAuth();
  if (!store) return null;
  const sections = store.why_shop ?? [];
  const hours = (store.opening_hours ?? "").split(/\r?\n/).filter(Boolean);
  const cover = store.cover_image_url || store.hero_image_url;

  return (
    <div className="why">
      <section className="why-hero">
        {cover ? <img src={cloudinaryImage(cover, { width: 1600, height: 560, crop: "fill" })} alt="" /> : null}
        <div className="why-hero-text">
          <p className="why-eyebrow">{store.name}</p>
          <h1>Why shop local?</h1>
          <p>Shopping on your own High Street is quicker, friendlier and keeps the village going. Here&apos;s what makes it worth it.</p>
        </div>
      </section>

      <div className="why-sections">
        {sections.map((s, i) => (
          <section key={s.title} className={`why-row ${i % 2 ? "flip" : ""}`}>
            {s.image ? (
              <div className="why-img">
                <img src={cloudinaryImage(s.image, { width: 900, height: 680, crop: "fill" })} alt="" loading="lazy" />
              </div>
            ) : null}
            <div className="why-copy">
              <span className="why-num">{String(i + 1).padStart(2, "0")}</span>
              <h2>{s.title}</h2>
              <p>{s.text}</p>
            </div>
          </section>
        ))}
      </div>

      <section className="why-end tex-waves">
        <div>
          <h2>Pop in, or order ahead</h2>
          {hours.length ? (
            <p className="why-hours">
              {hours.map((h) => (
                <span key={h}>{h}</span>
              ))}
            </p>
          ) : null}
        </div>
        <div className="hero-actions">
          {user && role !== "staff" ? (
            <Link href="/shop" className="btn btn-lg btn-gold">Start shopping</Link>
          ) : (
            <>
              <Link href="/signup" className="btn btn-lg btn-gold">Create an account</Link>
              <Link href="/shop" className="btn btn-lg btn-outline-light">Browse the shop</Link>
            </>
          )}
          {store.map_url ? (
            <a href={store.map_url} target="_blank" rel="noopener noreferrer" className="btn btn-lg btn-outline-light">Get directions</a>
          ) : null}
        </div>
      </section>
    </div>
  );
}
