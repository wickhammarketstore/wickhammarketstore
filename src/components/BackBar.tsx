"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const LABELS: Record<string, string> = {
  "/shop": "Shop",
  "/cart": "Basket",
  "/checkout": "Checkout",
  "/orders": "My orders",
  "/login": "Sign in",
  "/signup": "Create account",
  "/why-shop-local": "Why shop local",
  "/gallery": "Gallery",
  "/category": "Shop",
};

/** "← Back" (previous page in this site, else Home) and a Home › Page trail. */
export function BackBar() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const label = LABELS[pathname];
  if (!label) return null;

  function goBack() {
    const cameFromHere = document.referrer && new URL(document.referrer).origin === window.location.origin;
    if (cameFromHere && window.history.length > 1) router.back();
    else router.push("/");
  }

  return (
    <nav className="backbar" aria-label="Breadcrumb">
      <button className="back-btn" onClick={goBack}>
        <span aria-hidden="true">←</span> Back
      </button>
      <ol className="crumbs">
        <li>
          <Link href="/">Home</Link>
        </li>
        <li aria-current="page">{label}</li>
      </ol>
    </nav>
  );
}
