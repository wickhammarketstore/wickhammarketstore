"use client";

import Link from "next/link";
import { Icon } from "./Icon";
import { DEVELOPER } from "@/lib/site";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useStore } from "@/lib/store-config";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { cloudinaryImage } from "@/lib/format";
import { BackBar } from "./BackBar";
import { TabBar } from "./TabBar";
import OrderAlerts from "./OrderAlerts";

function Brand({ href, suffix }: { href: string; suffix?: string }) {
  const { store } = useStore();
  return (
    <Link href={href} className="brand">
      {store?.icon_url ? (
        <img src={cloudinaryImage(store.icon_url, { width: 96 })} alt="" className="brand-logo" />
      ) : null}
      <span className="brand-name">{store?.name ?? ""}</span>
      {suffix ? <span className="brand-suffix">{suffix}</span> : null}
    </Link>
  );
}

function CustomerHeader() {
  const { user, role, signOut } = useAuth();
  const { count } = useCart();
  const pathname = usePathname();
  const active = (p: string) => (pathname === p ? "nav-link active" : "nav-link");
  return (
    <header className="site-header">
      <div className="container header-row">
        <Brand href="/" />
        {/* Phones hide the menu (bottom tabs instead), so signing out lives here. */}
        {user ? (
          <button className="header-signout" onClick={() => signOut()} aria-label="Sign out">Sign out</button>
        ) : null}
        <nav className="nav">
          <Link href="/shop" className={active("/shop")}>Shop</Link>
          <Link href="/gallery" className={active("/gallery")}>Gallery</Link>
          {role === "staff" ? (
            <Link href="/admin" className="nav-link">Staff portal</Link>
          ) : user ? (
            <Link href="/orders" className={active("/orders")}>My orders</Link>
          ) : null}
          {role !== "staff" ? (
            <Link href="/cart" className={`${active("/cart")} cart-link`}>
              Basket{count > 0 ? <span className="badge">{count}</span> : null}
            </Link>
          ) : null}
          {user ? (
            <button className="link-button nav-link" onClick={() => signOut()}>Sign out</button>
          ) : (
            <Link href="/login" className="nav-link nav-cta">Sign in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function AdminHeader() {
  const { user, signOut, role } = useAuth();
  const pathname = usePathname();
  const active = (p: string) =>
    pathname === p || (p !== "/admin" && pathname.startsWith(p)) ? "nav-link active" : "nav-link";
  return (
    <header className="site-header admin">
      <div className="container header-row">
        <Brand href="/admin" suffix="Staff" />
        {user && role === "staff" ? (
          <nav className="nav">
            <Link href="/" className="nav-link">View shop</Link>
            <Link href="/admin" className={active("/admin")}>Orders</Link>
            <Link href="/admin/sales" className={active("/admin/sales")}>Sales</Link>
            <Link href="/admin/customers" className={active("/admin/customer")}>Customers</Link>
            <Link href="/admin/products" className={active("/admin/products")}>Products</Link>
            <Link href="/admin/offers" className={active("/admin/offers")}>Offers</Link>
            <Link href="/admin/gallery" className={active("/admin/gallery")}>Gallery</Link>
            <Link href="/admin/import" className={active("/admin/import")}>Import</Link>
            <button className="link-button nav-link" onClick={() => signOut()}>Sign out</button>
          </nav>
        ) : null}
      </div>
    </header>
  );
}

function Footer() {
  const { store } = useStore();
  if (!store) return null;
  const hours = (store.opening_hours ?? "").split(/\r?\n/).filter(Boolean);
  // "36 High Street, Wickham Market, Woodbridge, IP13 0QS" -> three lines, town and postcode together.
  const parts = (store.address ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const lines = parts.length > 3 ? [...parts.slice(0, -2), parts.slice(-2).join(", ")] : parts;
  const blurb = (store.about ?? "").split(/(?<=\.)\s/)[0];
  return (
    <footer className="site-footer tex-waves">
      <div className="container ft">
        <div className="ft-brand">
          <div className="ft-brand-row">
            <span className="ft-mark">
              {store.icon_url ? <img src={cloudinaryImage(store.icon_url, { width: 80 })} alt="" /> : null}
            </span>
            <span>
              <strong>{store.name}</strong>
              {store.tagline ? <em>{store.tagline}</em> : null}
            </span>
          </div>
          {blurb ? <p className="ft-blurb">{blurb}</p> : null}
        </div>
        {lines.length ? (
          <section className="ft-box">
            <div className="ft-box-head">
              <h4>Find us</h4>
              {store.map_url ? <a className="ft-map" href={store.map_url} target="_blank" rel="noopener noreferrer"><Icon name="pin" size={14} /> Map</a> : null}
            </div>
            <address>{lines.map((l) => <span key={l}>{l}</span>)}</address>
            {store.map_url ? <a className="ft-directions" href={store.map_url} target="_blank" rel="noopener noreferrer"><Icon name="pin" size={14} /> Get directions</a> : null}
          </section>
        ) : null}
        {hours.length ? (
          <section className="ft-box">
            <h4>Opening hours</h4>
            <dl className="ft-hours">
              {hours.map((h) => {
                const [days, ...rest] = h.split(":");
                return <div key={h}><dt>{rest.length ? days.trim() : h}</dt><dd>{rest.join(":").trim()}</dd></div>;
              })}
            </dl>
          </section>
        ) : null}
        {store.phone || store.email || store.facebook_url ? (
          <section className="ft-box">
            <h4>Contact</h4>
            {store.phone ? <a className="ft-contact" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={14} /> {store.phone}</a> : null}
            {store.email ? <a className="ft-contact" href={`mailto:${store.email}`}><Icon name="mail" size={14} /> {store.email}</a> : null}
            {store.facebook_url ? <a className="ft-contact" href={store.facebook_url} target="_blank" rel="noopener noreferrer"><Icon name="facebook" size={14} /> Follow us on Facebook</a> : null}
          </section>
        ) : null}
      </div>
      <div className="container ft-bottom">
        <nav className="ft-links" aria-label="Footer">
          <Link href="/shop">Order online</Link>
          <span>Pay and collect in store</span>
          {store.why_shop?.length ? <Link href="/why-shop-local">Why shop local?</Link> : null}
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
        <p className="ft-credit">
          Website by <a href={`mailto:${DEVELOPER.email}?subject=${encodeURIComponent("Website enquiry")}`}>{DEVELOPER.name}</a>
        </p>
      </div>
    </footer>
  );
}

/** Quieter pages carry the crest watermark; the richer pages use photos and textures instead. */
const WATERMARK_PAGES = new Set(["/login", "/signup", "/cart", "/checkout", "/orders", "/admin/login", "/forgot-password", "/new-password", "/admin/forgot-password", "/admin/new-password"]);

export function Chrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const { loading, error } = useStore();
  const { role } = useAuth();
  const isAdmin = pathname.startsWith("/admin");
  // Full-bleed pages manage their own width (landing hero, cover photo).
  const fullBleed = pathname === "/";

  if (error) {
    return (
      <main className="container page">
        <div className="notice error">{error}</div>
      </main>
    );
  }
  if (loading) {
    return <div className="page-loading" aria-busy="true" />;
  }
  return (
    <>
      {WATERMARK_PAGES.has(pathname) ? <div className="watermark" aria-hidden="true" /> : null}
      {isAdmin ? <AdminHeader /> : <CustomerHeader />}
      <main className={fullBleed ? "page-full" : "container page"}>
        {!isAdmin && !fullBleed ? <BackBar /> : null}
        {/* Staff hear new orders on every page, including while viewing the shop. */}
        {role === "staff" ? <OrderAlerts onShopPage={!isAdmin} /> : null}
        {children}
      </main>
      {isAdmin ? null : <Footer />}
      {isAdmin ? null : <TabBar />}
    </>
  );
}
