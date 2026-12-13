"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatDateTime, formatMoney } from "@/lib/format";
import { Spinner } from "@/components/Guards";
import Link from "next/link";
import { type Customer, signInLabel, initials, customerHref } from "@/lib/customers";

type Filter = "all" | "ordered" | "never" | "google";

/** Staff: everyone with a customer account, how they sign in, and what they've ordered. */
export default function AdminCustomersPage() {
  usePageTitle("Customers");
  const { store } = useStore();
  const [rows, setRows] = useState<Customer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    supabase.rpc("staff_customers").then(({ data, error }) => {
      if (error) setError(errorMessage(error));
      else setRows((data as Customer[]) ?? []);
    });
  }, []);

  const counts = useMemo(() => {
    const r = rows ?? [];
    return {
      all: r.length,
      ordered: r.filter((c) => c.order_count > 0).length,
      never: r.filter((c) => c.order_count === 0).length,
      google: r.filter((c) => c.sign_in.includes("google")).length,
    };
  }, [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter((c) => {
      if (filter === "ordered" && c.order_count === 0) return false;
      if (filter === "never" && c.order_count > 0) return false;
      if (filter === "google" && !c.sign_in.includes("google")) return false;
      return !q || [c.full_name, c.email, c.phone].some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, query, filter]);

  function downloadCsv() {
    const head = ["Name", "Email", "Phone", "Signs in with", "Joined", "Last signed in", "Orders", "Total spent", "Last order"];
    const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = shown.map((c) => [c.full_name, c.email, c.phone, c.sign_in, c.joined_at.slice(0, 10), c.last_sign_in_at?.slice(0, 10), c.order_count, Number(c.total_spent).toFixed(2), c.last_order_at?.slice(0, 10)].map(cell).join(","));
    const blob = new Blob([[head.map(cell).join(","), ...lines].join("\r\n")], { type: "text/csv" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `customers-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 style={{ marginBottom: "0.2rem" }}>Customers</h1>
          <p className="muted small" style={{ margin: 0 }}>Everyone with a customer account. Staff accounts aren&apos;t listed.</p>
        </div>
        {rows?.length ? <button className="btn btn-outline small" onClick={downloadCsv}>Download CSV</button> : null}
      </div>

      <div className="toolbar">
        <input type="search" placeholder="Search name, email or phone" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search customers" />
        <div className="chips">
          {([["all", "All"], ["ordered", "Have ordered"], ["never", "No orders yet"], ["google", "Google sign-in"]] as const).map(([k, label]) => (
            <button key={k} className={`chip ${filter === k ? "active" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {label} ({counts[k]})
            </button>
          ))}
        </div>
      </div>

      {error ? <div className="notice error">{error}</div> : null}
      {rows === null && !error ? <Spinner /> : null}
      {rows && shown.length === 0 ? <div className="empty muted">{rows.length ? "No customers match." : "No customer accounts yet."}</div> : null}

      {shown.length ? (
        <div className="cust-grid" data-testid="admin-customers">
          {shown.map((c) => (
            <Link key={c.id} href={customerHref(c.id)} className="cust-card">
              <span className="cust-top">
                <span className="cust-avatar" aria-hidden="true">{initials(c)}</span>
                <span className="cust-who">
                  <strong>{c.full_name || "No name given"}</strong>
                  <span className="muted small">{c.email}</span>
                  {c.phone ? <span className="muted small">{c.phone}</span> : null}
                </span>
              </span>
              <span className="cust-stats">
                <span><strong>{c.order_count}</strong><small>order{c.order_count === 1 ? "" : "s"}</small></span>
                <span><strong>{formatMoney(store, c.total_spent)}</strong><small>spent</small></span>
              </span>
              <span className="cust-foot muted small">
                <span>{signInLabel(c.sign_in)} · joined {formatDateTime(store, c.joined_at).split(",")[0]}</span>
                <span>{c.last_order_at ? "Last order " + formatDateTime(store, c.last_order_at).split(",")[0] : "No orders yet"}</span>
              </span>
              <span className="cust-go">View details →</span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
