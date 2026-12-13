"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatDateTime, formatMoney } from "@/lib/format";
import { Spinner } from "@/components/Guards";

type Customer = {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  sign_in: string;
  joined_at: string;
  last_sign_in_at: string | null;
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
};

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

  const signInLabel = (s: string) => s.split(" + ").map((x) => (x === "google" ? "Google" : x === "email" ? "Email" : x)).join(" + ");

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
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="lines customers-table" data-testid="admin-customers">
            <thead>
              <tr>
                <th style={{ paddingLeft: "1rem" }}>Customer</th>
                <th className="hide-sm">Signs in with</th>
                <th className="hide-sm">Joined</th>
                <th className="hide-sm">Last signed in</th>
                <th className="num">Orders</th>
                <th className="num">Spent</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td style={{ paddingLeft: "1rem" }}>
                    <strong>{c.full_name || "No name given"}</strong>
                    <div className="small"><a href={`mailto:${c.email}`}>{c.email}</a></div>
                    {c.phone ? <div className="small"><a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>{c.phone}</a></div> : null}
                    <div className="muted small show-sm">{signInLabel(c.sign_in)} · joined {formatDateTime(store, c.joined_at).split(",")[0]}</div>
                  </td>
                  <td className="hide-sm"><span className="cell-label">Signs in with</span>{signInLabel(c.sign_in)}</td>
                  <td className="hide-sm"><span className="cell-label">Joined</span>{formatDateTime(store, c.joined_at)}</td>
                  <td className="hide-sm"><span className="cell-label">Last signed in</span>{c.last_sign_in_at ? formatDateTime(store, c.last_sign_in_at) : "—"}</td>
                  <td className="num">
                    {c.order_count}
                    {c.last_order_at ? <div className="muted small">last {formatDateTime(store, c.last_order_at).split(",")[0]}</div> : null}
                  </td>
                  <td className="num">{formatMoney(store, c.total_spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
