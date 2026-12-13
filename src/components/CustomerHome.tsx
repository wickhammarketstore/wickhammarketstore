"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store-config";
import { cloudinaryImage, formatMoney } from "@/lib/format";
import type { Order } from "@/lib/types";
import { StatusBadge } from "./StatusTrail";
import { VisitUs } from "./VisitUs";
import { Icon } from "./Icon";
import { Lifestyle } from "./Lifestyle";
import { HomeOffers } from "./Offers";
import { FreshHero, FreshCategoryPanels } from "./Fresh";

/** Signed-in customer home: cover photo, then the main options. */
export function CustomerHome() {
  const { store, design } = useStore();
  const { user, profile, role } = useAuth();
  const isStaff = role === "staff";
  const [openOrders, setOpenOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("orders")
      .select("*")
      .eq("customer_id", user.id)
      .in("status", ["placed", "packed"])
      .order("created_at", { ascending: false })
      .limit(3)
      .then(({ data }) => setOpenOrders((data as Order[]) ?? []));
    supabase
      .from("products")
      .select("category")
      .eq("in_stock", true)
      .then(({ data }) => setCategories([...new Set((data ?? []).map((p) => p.category).filter(Boolean) as string[])]));
  }, [user]);

  const orderedCategories = useMemo(() => {
    const order = store?.categories ?? [];
    return [...categories].sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b);
    });
  }, [categories, store]);

  if (!store) return null;
  const firstName = (profile?.full_name || "").trim().split(/\s+/)[0];

  const openOrderList = openOrders.length ? (
    <section className="open-orders">
      {openOrders.map((o) => (
        <Link key={o.id} href="/orders" className="open-order card">
          <span>
            <strong>Order #{o.order_number}</strong>
            <span className="muted small"> · {formatMoney(store, o.total)} to pay in store</span>
          </span>
          <StatusBadge status={o.status} />
        </Link>
      ))}
    </section>
  ) : null;

  const whyShopLocal = store.why_shop?.length ? (
    <section className="why-promo-wrap">
      <Link href="/why-shop-local" className="why-promo">
        {store.why_shop[0]?.image ? (
          <img src={cloudinaryImage(store.why_shop[0].image, { width: 500, height: 300, crop: "fill" })} alt="" />
        ) : null}
        <span className="why-promo-text">
          <span className="why-promo-title">Why shop local?</span>
          <span>Everything in one trip, your Post Office on the High Street, and orders ready when you are.</span>
        </span>
        <span className="why-promo-go">Find out more →</span>
      </Link>
    </section>
  ) : null;

  // Fresh design: the same animated basket hero and category panels as the signed-out page.
  if (design === "fresh") {
    return (
      <div className="home fresh-landing fresh-home">
        <FreshHero />
        <section className="welcome-strip">
          <h2>{firstName ? `Welcome back, ${firstName}` : `Welcome to ${store.name}`}</h2>
          <nav className="ws-links" aria-label="Your account">
            {isStaff ? (
              <Link href="/admin" className="ws-link"><Icon name="orders" /> Staff portal</Link>
            ) : (
              <Link href="/orders" className="ws-link"><Icon name="orders" /> My orders</Link>
            )}
            {store.address ? <a href="#find-us" className="ws-link"><Icon name="pin" /> Find us</a> : null}
          </nav>
        </section>
        {openOrderList}
        <HomeOffers />
        <section className="section">
          <div className="fresh-cats-head"><h2>Shop by category</h2><Link href="/shop" className="fresh-link">View all →</Link></div>
          <FreshCategoryPanels categories={orderedCategories} />
        </section>
        <section className="section"><VisitUs /></section>
        {whyShopLocal}
      </div>
    );
  }

  return (
    <div className="home">
      <section className="cover">
        {store.cover_image_url ? (
          <img
            className="cover-img"
            src={cloudinaryImage(store.cover_image_url, { width: 1600, height: 560, crop: "fill" })}
            alt=""
          />
        ) : null}
        <div className="cover-overlay">
          {store.icon_url ? <img className="cover-crest" src={cloudinaryImage(store.icon_url, { width: 120 })} alt="" /> : null}
          <h1>{firstName ? `Welcome back, ${firstName}` : `Welcome to ${store.name}`}</h1>
          {store.tagline ? <p>{store.tagline}</p> : null}
        </div>
      </section>

      {openOrderList}

      <section className="options options-home">
        <Link href="/shop" className="option option-primary">
          <span className="option-icon"><Icon name="shop" /></span>
          <span className="option-title">Start shopping</span>
          <span className="option-text">Browse everything in store and build your order.</span>
        </Link>
        {isStaff ? (
          <Link href="/admin" className="option">
            <span className="option-icon"><Icon name="orders" /></span>
            <span className="option-title">Staff portal</span>
            <span className="option-text">Orders, products, offers and invoice import.</span>
          </Link>
        ) : (
          <Link href="/orders" className="option">
            <span className="option-icon"><Icon name="orders" /></span>
            <span className="option-title">My orders</span>
            <span className="option-text">Track your orders and see when they&apos;re ready.</span>
          </Link>
        )}
        {store.address ? (
          <a href="#find-us" className="option">
            <span className="option-icon"><Icon name="pin" /></span>
            <span className="option-title">Find us</span>
            <span className="option-text">See us on the map, plus our opening hours.</span>
          </a>
        ) : null}
      </section>

      <section className="band band-paper">
        <div className="band-inner">
          <Lifestyle />
        </div>
      </section>

      {orderedCategories.length ? (
        <section className="section">
          <h2 className="section-title left">Shop by category</h2>
          <div className="category-tiles">
            {orderedCategories.map((c) => (
              <Link key={c} href={`/shop?category=${encodeURIComponent(c)}`} className="category-tile">
                {c}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="section">
        <VisitUs />
      </section>

      {whyShopLocal}
    </div>
  );
}
