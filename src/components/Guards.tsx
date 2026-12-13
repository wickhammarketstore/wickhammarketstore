"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" aria-hidden="true" />
      <span className="muted">{label}</span>
    </div>
  );
}

/** Signed-in customers only. Staff accounts are sent to the admin portal. */
export function RequireCustomer({ children }: { children: ReactNode }) {
  const { user, role, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (role === "staff") router.replace("/admin");
  }, [loading, user, role, router, pathname]);

  if (loading || !user || role !== "customer") return <Spinner />;
  return <>{children}</>;
}

/** Staff only. Customers are sent back to the shop; signed-out visitors to the staff login. */
export function RequireStaff({ children }: { children: ReactNode }) {
  const { user, role, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/admin/login");
    else if (role !== "staff") router.replace("/");
  }, [loading, user, role, router]);

  if (loading || !user || role !== "staff") return <Spinner />;
  return <>{children}</>;
}
