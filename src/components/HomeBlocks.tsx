"use client";

/* Home page blocks from the phone design: intro card, welcome card, category cards, more departments, promo banner, shop photos, why shop local. */
import Link from "next/link";
import type { ReactNode } from "react";
import { useStore } from "@/lib/store-config";
import { categoryHref, cloudinaryImage } from "@/lib/format";
import type { Store } from "@/lib/types";
import { GroceryIcon, iconForCategory } from "./GroceryIcons";
import { Icon } from "./Icon";
import { OpenChip } from "./VisitUs";

/** Tobacco and vape categories: never shown with pictures or as feature cards (UK advertising rules). */
export const AGE_ONLY = /cigar|tobacco|vape|nicotine/i;

const shopLink = categoryHref;
const cardLabel = (store: Store | null, c: string) => store?.category_cards?.[c]?.label ?? c;
const TINTS = ["green", "pink", "yellow", "lavender", "blue", "sand"] as const;

/** Phones, signed out: who we are, open now, address, two quick facts and a link to "Why shop local". */
export function StoreIntro() {
  const { store } = useStore();
  if (!store) return null;
  const facts = (store.highlights ?? []).slice(-2);
  return (
    <section className="home-card store-intro has-bg" aria-label="About the shop">
      <CardBackdrop />
      <div className="hc-top">
        <div>
          <p className="hc-eyebrow">Welcome to</p>
          <h2 className="hc-title">{store.name}</h2>
          {store.tagline ? <p className="hc-tagline">{store.tagline}</p> : null}
        </div>
        <OpenChip withTime={false} />
      </div>
      {store.address ? <p className="hc-address">{store.address}</p> : null}
      {facts.length ? (
        <ul className="hc-facts">
          {facts.map((f) => (
            <li key={f.title}>
              <GroceryIcon name={f.icon ?? "bag"} size={26} />
              <span><strong>{f.title}</strong>{f.text ? <small>{f.text}</small> : null}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <Link href="/why-shop-local" className="hc-link">Why shop local? <span aria-hidden="true">→</span></Link>
    </section>
  );
}

/** Signed in: welcome back and whether the shop is open now. (Orders and Find us are already in the header and tab bar.) */
export function WelcomeCard({ firstName }: { firstName?: string }) {
  const { store } = useStore();
  if (!store) return null;
  return (
    <section className="home-card welcome-card has-bg" aria-label="Welcome">
      <CardBackdrop />
      <div className="hc-top">
        <h2 className="hc-hello">{firstName ? `Welcome back, ${firstName}` : `Welcome to ${store.name}`}</h2>
        <OpenChip />
      </div>
    </section>
  );
}

/** The shopfront photo, faded right back, behind the intro and welcome cards. */
function CardBackdrop() {
  const { store } = useStore();
  if (!store?.hero_image_url) return null;
  return <img className="hc-bg" src={cloudinaryImage(store.hero_image_url, { width: 1400, height: 520, crop: "fill" })} alt="" aria-hidden="true" />;
}

function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="home-head">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** Pastel category cards: icon and arrow on top, name and a one-line note below. */
export function CategoryCards({ categories, counts }: { categories: string[]; /** product count per category (shop page) */ counts?: Map<string, number> }) {
  const { store } = useStore();
  if (!categories.length) return null;
  return (
    <div className="cat-cards">
      {categories.map((c, k) => {
        const note = store?.category_cards?.[c]?.note;
        return (
          <Link key={c} href={shopLink(c)} className={`cat-card ${AGE_ONLY.test(c) ? "tint-grey" : `tint-${TINTS[k % TINTS.length]}`}`}>
            <span className="cc-top">
              {/* Tobacco and vapes: no picture (UK rules), only the 18+ mark */}
              {AGE_ONLY.test(c) ? <span className="age-badge cc-age">18+</span> : <GroceryIcon name={iconForCategory(c)} size={40} className="cc-icon" />}
              <span className="cc-go" aria-hidden="true">→</span>
            </span>
            <span className="cc-name">{cardLabel(store, c)}</span>
            {note ? <span className="cc-note">{note}</span> : null}
            {counts?.get(c) ? <span className="cc-count">{counts.get(c)} product{counts.get(c) === 1 ? "" : "s"}</span> : null}
          </Link>
        );
      })}
    </div>
  );
}

/** The departments without a card, as chips; tobacco and vapes in their own 18+ group (names only). */
export function MoreDepartments({ categories, id, heading, counts }: { categories: string[]; id?: string; heading?: string; counts?: Map<string, number> }) {
  const { store } = useStore();
  const normal = categories.filter((c) => !AGE_ONLY.test(c));
  const age = categories.filter((c) => AGE_ONLY.test(c));
  if (!categories.length) return null;
  const title = heading ?? "More departments";
  return (
    <div className="home-card more-depts" id={id}>
      <div className="md-head">
        <h3>{title}</h3>
        <span>{categories.length} departments</span>
      </div>
      {normal.length ? (
        <div className="md-chips">
          {normal.map((c) => (
            <Link key={c} href={shopLink(c)} className="md-chip">
              <GroceryIcon name={iconForCategory(c)} size={20} /> {cardLabel(store, c)}
            </Link>
          ))}
        </div>
      ) : null}
      {age.length ? (
        <div className="md-age">
          <p><span className="age-badge">18+</span> Age-restricted counter (ID required on collection)</p>
          <div className="md-chips">
            {age.map((c) => (
              <Link key={c} href={shopLink(c)} className="md-chip plain">{cardLabel(store, c)}{counts?.get(c) ? <small> · {counts.get(c)}</small> : null}</Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Signed-in "Shop by category": the first eight departments as cards, the rest grouped underneath.
 * "View all" jumps to the grouped list.
 */
export function ShopByCategory({ categories }: { categories: string[] }) {
  if (!categories.length) return null;
  const main = categories.filter((c) => !AGE_ONLY.test(c)).slice(0, 8);
  const rest = categories.filter((c) => !main.includes(c));
  return (
    <section className="home-section" id="shop-by-category">
      <SectionHead title="Shop by category">
        {rest.length ? (
          <a href="#more-departments" className="home-link">View all ({categories.length}) <span aria-hidden="true">↓</span></a>
        ) : (
          <Link href="/shop" className="home-link">View all <span aria-hidden="true">→</span></Link>
        )}
      </SectionHead>
      <CategoryCards categories={main} />
      <MoreDepartments categories={rest} id="more-departments" />
    </section>
  );
}

/** Shop by category: six featured category cards (store order, e.g. beers first) and the first promo as a banner. */
export function FeaturedCategoryCards() {
  const { store } = useStore();
  const featured = (store?.featured_categories ?? []).filter((c) => !AGE_ONLY.test(c)).slice(0, 6);
  const promo = store?.promos?.[0];
  if (!featured.length) return null;
  return (
    <section className="home-section" id="shop-by-category">
      <SectionHead title="Shop by category">
        <Link href="/shop" className="home-link">View all <span aria-hidden="true">→</span></Link>
      </SectionHead>
      <CategoryCards categories={featured} />
      {promo ? (
        <Link href={promo.href ?? (promo.category ? shopLink(promo.category) : "/shop")} className="promo-banner tint-green">
          <span>
            <strong>{promo.title}</strong>
            {promo.text ? <small>{promo.text}</small> : null}
          </span>
          <span className="pb-btn">Shop now</span>
        </Link>
      ) : null}
    </section>
  );
}

/** A few shop photos with captions (two on phones, four on wider screens) and a link to the full gallery. */
export function ShopPhotos() {
  const { store } = useStore();
  const photos = (store?.gallery ?? []).slice(0, 4);
  if (!photos.length) return null;
  return (
    <section className="home-section">
      <SectionHead title="Inside the shop"><Link href="/gallery" className="home-link">See all photos <span aria-hidden="true">→</span></Link></SectionHead>
      <div className="shop-photos">
        {photos.map((p) => (
          <figure key={p.url} className="home-card shop-photo">
            <img src={cloudinaryImage(p.url, { width: 480, height: 300, crop: "fill" })} alt={p.caption ?? ""} loading="lazy" decoding="async" />
            {p.caption ? <figcaption>{p.caption}</figcaption> : null}
          </figure>
        ))}
      </div>
    </section>
  );
}

/** Photo card linking to the "Why shop local" page. */
export function WhyLocalCard() {
  const { store } = useStore();
  if (!store?.why_shop?.length) return null;
  const image = store.why_image || store.why_shop[0]?.image;
  return (
    <section className="home-section">
      <Link href="/why-shop-local" className="home-card why-card">
        {image ? <img src={cloudinaryImage(image, { width: 900, height: 420, crop: "fill" })} alt="" loading="lazy" decoding="async" /> : null}
        <span className="why-card-text">
          <span className="why-card-title">Why shop local?</span>
          <span>Everything in one trip, your Post Office on the High Street, and orders ready when you are.</span>
          <span className="home-link">Find out more <span aria-hidden="true">→</span></span>
        </span>
      </Link>
    </section>
  );
}
