"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import { Icon } from "./Icon";

/** App-style bottom navigation for phones (customer pages only). */
export function TabBar() {
  const pathname = usePathname() || "/";
  const { user, role } = useAuth();
  const { count } = useCart();
  const tabs = [
    { href: "/", label: "Home", icon: "home" as const },
    { href: "/shop", label: "Shop", icon: "shop" as const },
    { href: "/gallery", label: "Gallery", icon: "photo" as const },
    ...(role === "staff" ? [] : [{ href: "/cart", label: "Basket", icon: "basket" as const, badge: count }]),
    role === "staff"
      ? { href: "/admin", label: "Staff", icon: "user" as const }
      : user
        ? { href: "/orders", label: "Orders", icon: "orders" as const }
        : { href: "/login", label: "Sign in", icon: "user" as const },
  ];
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((t) => {
        const active = t.href === "/" ? pathname === "/" : pathname.startsWith(t.href) || (t.href === "/shop" && pathname.startsWith("/category"));
        return (
          <Link key={t.href} href={t.href} className={`tab-item ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
            <span className="tab-icon">
              <Icon name={t.icon} size={24} />
              {t.badge ? <span className="tab-badge">{t.badge}</span> : null}
            </span>
            <span className="tab-label">{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
