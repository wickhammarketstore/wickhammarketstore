"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { RequireStaff } from "@/components/Guards";
import OrderAlerts from "@/components/OrderAlerts";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // Pages a signed-out (or mid-reset) staff member must reach.
  if (["/admin/login", "/admin/forgot-password", "/admin/new-password"].includes(pathname)) return <>{children}</>;
  return (
    <RequireStaff>
      <OrderAlerts />
      {children}
    </RequireStaff>
  );
}
