"use client";

import Link from "next/link";
import { useStore } from "@/lib/store-config";
import { cloudinaryImage } from "@/lib/format";

/** "Everything for everyday life": photo cards that lead into the shop. */
export function Lifestyle() {
  const { store } = useStore();
  const cards = store?.lifestyle ?? [];
  if (!cards.length) return null;
  return (
    <div className="lifestyle">
      <div className="lifestyle-head">
        <h2 className="section-title">Everything for everyday life</h2>
        <p>
          Your village shop has more than you&apos;d think. From the weekly top-up to a last-minute birthday card,
          make life a little easier, right here on the High Street.
        </p>
        {store?.why_shop?.length ? (
          <Link href="/why-shop-local" className="hero-browse">Why shop local? →</Link>
        ) : null}
      </div>
      <div className="lifestyle-grid">
        {cards.map((c) => {
          const body = (
            <>
              <img src={cloudinaryImage(c.image, { width: 640, height: 480, crop: "fill" })} alt="" loading="lazy" />
              <span className="lifestyle-text">
                <span className="lifestyle-title">{c.title}</span>
                {c.text ? <span className="lifestyle-desc">{c.text}</span> : null}
                {c.category ? <span className="lifestyle-cta">Shop {c.category} →</span> : null}
              </span>
            </>
          );
          return c.category ? (
            <Link key={c.title} href={`/shop?category=${encodeURIComponent(c.category)}`} className="lifestyle-card">
              {body}
            </Link>
          ) : (
            <div key={c.title} className="lifestyle-card">
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
