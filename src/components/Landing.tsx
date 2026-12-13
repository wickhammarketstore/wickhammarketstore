"use client";

import Link from "next/link";
import { useStore } from "@/lib/store-config";
import { cloudinaryImage } from "@/lib/format";
import { Gallery } from "./Gallery";
import { VisitUs } from "./VisitUs";
import { Lifestyle } from "./Lifestyle";
import { Reveal } from "./Reveal";
import { HomeOffers } from "./Offers";
import { FreshHero, FreshCategoryPanels, FreshPromos, FreshWelcome, FreshServices } from "./Fresh";
import { StoreIntro, FeaturedCategoryCards, ShopPhotos } from "./HomeBlocks";

export function Landing() {
  const { store, design } = useStore();
  if (!store) return null;
  if (design === "fresh") return <FreshLanding />;

  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-text">
          {store.logo_url ? (
            <img className="hero-logo" src={cloudinaryImage(store.logo_url, { width: 640 })} alt={store.name} />
          ) : null}
          {/* Text version of the brand, used by designs that place the hero over a photo */}
          <div className={`hero-brand ${store.logo_url ? "" : "always"}`}>
            {store.icon_url ? <img src={cloudinaryImage(store.icon_url, { width: 200 })} alt="" /> : null}
            <h1 className="hero-title">{store.name}</h1>
            {store.tagline ? <p className="hero-tagline">{store.tagline}</p> : null}
          </div>
          <div className="rule" aria-hidden="true" />
          {store.about ? <p className="hero-about">{store.about}</p> : null}
          <div className="hero-actions">
            <Link href="/signup" className="btn btn-lg">Create an account</Link>
            <Link href="/login" className="btn btn-lg btn-outline">Sign in</Link>
          </div>
          <Link href="/shop" className="hero-browse">Or browse the shop first →</Link>
        </div>
        {store.gallery?.length >= 4 ? (
          <div className="hero-collage" aria-hidden="true">
            {store.gallery.slice(0, 4).map((p) => (
              <img key={p.url} src={cloudinaryImage(p.url, { width: 420, height: 420, crop: "fill" })} alt="" />
            ))}
          </div>
        ) : null}
        {store.hero_image_url ? (
          /* Wide crop of the same photo, for designs with a full-width photo hero */
          <img
            className="hero-wide"
            src={cloudinaryImage(store.hero_image_url, { width: 1800, height: 760, crop: "fill" })}
            alt=""
          />
        ) : null}
        {store.hero_image_url ? (
          <div className="hero-photo">
            <img
              src={cloudinaryImage(store.hero_image_url, { width: 720, height: 860, crop: "fill" })}
              alt={`${store.name} shopfront`}
            />
          </div>
        ) : null}
      </section>

      <section className="band band-paper">
        <div className="band-inner">
          <Lifestyle />
        </div>
      </section>

      <section className="section">
        <VisitUs />
      </section>

      {store.gallery?.length ? (
        <section className="section">
          <h2 className="section-title">Inside the shop</h2>
          <Gallery photos={store.gallery} />
        </section>
      ) : null}

      <section className="section cta-band tex-waves">
        <h2>Ready to order?</h2>
        <p>Create a free account in a minute. Pay when you collect.</p>
        <div className="hero-actions">
          <Link href="/signup" className="btn btn-lg btn-gold">Create an account</Link>
          <Link href="/login" className="btn btn-lg btn-outline-light">Sign in</Link>
        </div>
      </section>
    </div>
  );
}

/** The Fresh design's landing page. */
function FreshLanding() {
  const { store } = useStore();
  if (!store) return null;
  return (
    <div className="landing fresh-landing home-v2">
      {/* Phones: intro card first, then the hero. Wider screens keep the hero on top with the welcome band under it. */}
      <StoreIntro className="m-only" />
      <FreshHero />
      <div className="d-only"><FreshWelcome /></div>
      <HomeOffers />
      <Reveal><FreshServices backdrop={store.textures?.counter} /></Reveal>
      {/* Phones: category cards and one promo banner. Wider screens: the expanding panels and all promos. */}
      <div className="m-only"><FeaturedCategoryCards /></div>
      <section className="section d-only">
        <div className="fresh-cats-head"><h2>Shop by category</h2><a href="/shop" className="fresh-link">View all →</a></div>
        <Reveal><FreshCategoryPanels categories={(store.featured_categories ?? []).slice(0, 6)} /></Reveal>
      </section>
      <section className="section d-only"><Reveal><FreshPromos /></Reveal></section>
      <div className="m-only"><ShopPhotos /></div>
      {store.gallery?.length ? (
        <section className="section d-only">
          <h2 className="section-title">Inside the shop</h2>
          <Gallery photos={store.gallery} />
        </section>
      ) : null}
      <section className="section"><Reveal><VisitUs /></Reveal></section>
      <section className="section cta-band tex-waves">
        <h2>Ready to order?</h2>
        <p>Create a free account in a minute. Pay when you collect.</p>
        <div className="hero-actions">
          <Link href="/signup" className="btn btn-lg btn-gold">Create an account</Link>
          <Link href="/login" className="btn btn-lg btn-outline-light">Sign in</Link>
        </div>
      </section>
    </div>
  );
}
