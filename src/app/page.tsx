"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { usePageTitle } from "@/lib/store-config";
import { Spinner } from "@/components/Guards";
import { Landing } from "@/components/Landing";
import { CustomerHome } from "@/components/CustomerHome";

/** Signed out: landing page. Signed in (customer, or staff previewing the shop): cover + options. */
export default function HomePage() {
  usePageTitle();
  const { user, role, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Landing />;
  return (
    <>
      {role === "staff" ? (
        <div className="staff-preview-bar">
          <span>You&apos;re viewing the shop as staff. Staff accounts can&apos;t place orders.</span>
          <Link href="/admin" className="btn small">Back to staff portal</Link>
        </div>
      ) : null}
      <CustomerHome />
    </>
  );
}
