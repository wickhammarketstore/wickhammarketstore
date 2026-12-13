"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import type { Offer } from "@/lib/types";
import { offerBadge, offerEnds, useOffers } from "@/lib/offers";
import { useStore } from "@/lib/store-config";
import { GroceryIcon, iconForCategory, pastelFor } from "./GroceryIcons";

/** Splits "20% OFF" into a giant "20%" and a small "OFF"; other badges stay whole. */
function BadgeText({ text }: { text: string }) {
  const m = /^(\d+(?:\.\d+)?%|£\s?\d+(?:\.\d{2})?)\s*(.*)$/i.exec(text.trim());
  if (!m) return <span className="offer-big small-big">{text}</span>;
  return (
    <>
      <span className="offer-big">{m[1]}</span>
      {m[2] ? <span className="offer-off">{m[2]}</span> : null}
    </>
  );
}

/**
 * Coupon-style offer cards: a colour block with a giant figure, notched like a ticket.
 * `onPick` (shop page) filters in place; otherwise each card links into the shop.
 */
export function OfferCards({ offers, onPick, className = "" }: { offers: Offer[]; onPick?: (o: Offer) => void; className?: string }) {
  const { store } = useStore();
  if (!offers.length) return null;
  return (
    <div className={`offer-cards ${className}`}>
      {offers.map((o) => {
        const bg = o.colour || pastelFor(o.category || o.title);
        const ends = offerEnds(o, store?.locale);
        const body = (
          <>
            <span className="offer-figure"><BadgeText text={offerBadge(o)} /></span>
            <span className="offer-copy">
              <span className="offer-title">{o.title}</span>
              {o.subtitle ? <span className="offer-sub">{o.subtitle}</span> : null}
              <span className="offer-meta">
                {ends ? <span className="offer-ends">{ends}</span> : null}
                <span className="offer-go">Shop the offer <span aria-hidden="true">→</span></span>
              </span>
            </span>
            <GroceryIcon name={iconForCategory(o.category || "")} size={84} className="offer-icon" />
          </>
        );
        const style = { "--offer": bg } as CSSProperties;
        return onPick ? (
          <button key={o.id} type="button" className="offer-card" style={style} onClick={() => onPick(o)} data-offer-id={o.id}>{body}</button>
        ) : (
          <Link key={o.id} href={`/shop?offer=${o.id}`} className="offer-card" style={style} data-offer-id={o.id}>{body}</Link>
        );
      })}
    </div>
  );
}

/** Home-page "Offers this week" band; renders nothing when there are no live offers. */
export function HomeOffers() {
  const { offers } = useOffers();
  if (!offers?.length) return null;
  return (
    <section className="section home-offers" aria-labelledby="home-offers-h">
      <div className="fresh-cats-head">
        <h2 id="home-offers-h">Offers this week</h2>
        <Link href="/shop?category=Offers" className="fresh-link">All deals →</Link>
      </div>
      <OfferCards offers={offers} className="offer-row" />
    </section>
  );
}
