"use client";

import Link from "next/link";
import { DEVELOPER } from "@/lib/site";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useStore } from "@/lib/store-config";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { cloudinaryImage } from "@/lib/format";
import { BackBar } from "./BackBar";
import { TabBar } from "./TabBar";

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
            <Link href="/admin/customers" className={active("/admin/customers")}>Customers</Link>
            <Link href="/admin/products" className={active("/admin/products")}>Products</Link>
            <Link href="/admin/offers" className={active("/admin/offers")}>Offers</Link>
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
  return (
    <footer className="site-footer tex-waves">
      <div className="container footer-grid">
        <div>
          <div className="footer-brand">
            {store.icon_url ? <img src={cloudinaryImage(store.icon_url, { width: 80 })} alt="" /> : null}
            <strong>{store.name}</strong>
          </div>
          {store.tagline ? <p className="footer-tagline">{store.tagline}</p> : null}
        </div>
        {store.address ? (
          <div>
            <h4>Find us</h4>
            <p>
              {store.address}
              {store.map_url ? (
                <>
                  <br />
                  <a href={store.map_url} target="_blank" rel="noopener noreferrer">Get directions →</a>
                </>
              ) : null}
            </p>
          </div>
        ) : null}
        {hours.length ? (
          <div>
            <h4>Opening hours</h4>
            <p>
              {hours.map((h) => (
                <span key={h}>
                  {h}
                  <br />
                </span>
              ))}
            </p>
          </div>
        ) : null}
        {store.phone || store.email ? (
          <div>
            <h4>Contact</h4>
            <p>
              {store.phone ? <a href={`tel:${store.phone.replace(/\s+/g, "")}`}>{store.phone}</a> : null}
              {store.phone && store.email ? <br /> : null}
              {store.email ? <a href={`mailto:${store.email}`}>{store.email}</a> : null}
            </p>
          </div>
        ) : null}
      </div>
      <div className="container footer-note">
        Order online · Pay and collect in store
        {store.why_shop?.length ? <> · <Link href="/why-shop-local">Why shop local?</Link></> : null}
        {" · "}<Link href="/privacy">Privacy</Link>{" · "}<Link href="/terms">Terms</Link>
      </div>
      <div className="container footer-credit">
        Website by <a href={`mailto:${DEVELOPER.email}?subject=${encodeURIComponent("Website enquiry")}`}>{DEVELOPER.name}</a>
      </div>
    </footer>
  );
}

/** Quieter pages carry the crest watermark; the richer pages use photos and textures instead. */
const WATERMARK_PAGES = new Set(["/login", "/signup", "/cart", "/checkout", "/orders", "/admin/login", "/forgot-password", "/new-password", "/admin/forgot-password", "/admin/new-password"]);

export function Chrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const { loading, error } = useStore();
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
        {children}
      </main>
      {isAdmin ? null : <Footer />}
      {isAdmin ? null : <TabBar />}
    </>
  );
}
