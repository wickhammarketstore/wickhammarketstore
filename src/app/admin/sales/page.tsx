"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { formatMoney } from "@/lib/format";
import { Spinner } from "@/components/Guards";
import type { Store } from "@/lib/types";

type Period = "today" | "yesterday" | "7d" | "30d" | "60d" | "90d";
const PERIODS: { key: Period; label: string; prev: string }[] = [
  { key: "today", label: "Today", prev: "yesterday" },
  { key: "yesterday", label: "Yesterday", prev: "the day before" },
  { key: "7d", label: "Last 7 days", prev: "the 7 days before" },
  { key: "30d", label: "Last 30 days", prev: "the 30 days before" },
  { key: "60d", label: "Last 60 days", prev: "the 60 days before" },
  { key: "90d", label: "Last 90 days", prev: "the 90 days before" },
];

type Point = { t: string; sales: number; orders: number };
type Dashboard = {
  hourly: boolean;
  totals: { orders: number; sales: number; collected: number; waiting: number; customers: number };
  previous: { orders: number; sales: number; customers: number };
  new_customers: number;
  series: Point[];
  top: { name: string; qty: number; sales: number }[];
};

const num = (v: unknown) => Number(v ?? 0);

/** "+12%" / "−5%" against the previous period; null when there's nothing to compare with. */
function change(now: number, before: number): { pct: number; text: string } | null {
  if (!before) return null;
  const pct = ((now - before) / before) * 100;
  const r = Math.round(pct);
  return { pct, text: `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r)}%` };
}

function StatTile({ label, value, delta, vs, note }: { label: string; value: string; delta?: { pct: number; text: string } | null; vs: string; note?: string }) {
  return (
    <div className="stat-tile">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {delta === undefined ? null : delta ? (
        <span className={`stat-delta ${delta.pct > 0.5 ? "up" : delta.pct < -0.5 ? "down" : "flat"}`}>
          <span aria-hidden="true">{delta.pct > 0.5 ? "▲" : delta.pct < -0.5 ? "▼" : "●"}</span> {delta.text} <span className="muted">vs {vs}</span>
        </span>
      ) : (
        <span className="stat-delta flat muted">Nothing to compare in {vs}</span>
      )}
      {note ? <span className="stat-note muted">{note}</span> : null}
    </div>
  );
}

/** Round axis maximum and 3–5 clean ticks. */
function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1, 2, 3, 4, 5];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = 0; v < max + step * 0.999; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

function axisMoney(store: Store | null, v: number) {
  if (v >= 1000) return `£${(v / 1000).toFixed(v % 1000 ? 1 : 0)}K`;
  return Number.isInteger(v) ? `£${v}` : formatMoney(store, v);
}

function bucketLabel(t: string, hourly: boolean, long = false) {
  const d = new Date(t + ":00");
  if (hourly) return `${String(d.getHours()).padStart(2, "0")}:00${long ? `–${String((d.getHours() + 1) % 24).padStart(2, "0")}:00` : ""}`;
  return d.toLocaleDateString("en-GB", long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });
}

/** Single-series column chart of sales per hour/day, with a hover tooltip per column. */
function SalesChart({ data, hourly, store }: { data: Point[]; hourly: boolean; store: Store | null }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 240, padL = 48, padR = 8, padT = 12, padB = 28;
  const plotW = width - padL - padR, plotH = H - padT - padB;
  const ticks = niceTicks(Math.max(...data.map((d) => d.sales), 0));
  const top = ticks[ticks.length - 1] || 1;
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.max(1.5, Math.min(24, slot * 0.72));
  const y = (v: number) => padT + plotH - (v / top) * plotH;
  // label every n-th column so x labels never collide (~56px apart)
  const every = Math.max(1, Math.ceil(56 / slot));
  const h = hover != null ? data[hover] : null;

  return (
    <div className="sales-chart" ref={wrap} onMouseLeave={() => setHover(null)}>
      <svg width={width} height={H} role="img" aria-label={`Sales per ${hourly ? "hour" : "day"}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} className={t === 0 ? "axis-base" : "grid"} />
            <text x={padL - 8} y={y(t)} dy="0.32em" textAnchor="end" className="tick">{axisMoney(store, t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = padL + i * slot + (slot - barW) / 2;
          const bh = Math.max(0, y(0) - y(d.sales));
          const r = Math.min(4, barW / 2, bh);
          return (
            <g key={d.t}>
              {bh > 0 ? (
                <path
                  className={`bar ${hover != null && hover !== i ? "dim" : ""}`}
                  d={`M${x},${y(0)} V${y(0) - bh + r} Q${x},${y(0) - bh} ${x + r},${y(0) - bh} H${x + barW - r} Q${x + barW},${y(0) - bh} ${x + barW},${y(0) - bh + r} V${y(0)} Z`}
                />
              ) : null}
              {i % every === 0 ? (
                <text x={padL + i * slot + slot / 2} y={H - 8} textAnchor="middle" className="tick">{bucketLabel(d.t, hourly)}</text>
              ) : null}
              {/* hit target: the whole column, bigger than the bar */}
              <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill="transparent"
                onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {h && hover != null ? (
        <div className="chart-tip" style={{ left: Math.min(width - 170, Math.max(0, padL + hover * slot + slot / 2 - 80)), top: Math.max(0, y(h.sales) - 70) }}>
          <strong>{bucketLabel(h.t, hourly, true)}</strong>
          <span>{formatMoney(store, h.sales)} sales</span>
          <span className="muted">{h.orders} order{h.orders === 1 ? "" : "s"}</span>
        </div>
      ) : null}
    </div>
  );
}

/** Staff: sales figures for a chosen period, compared with the period before. */
export default function AdminSalesPage() {
  usePageTitle("Sales");
  const { store } = useStore();
  const [period, setPeriod] = useState<Period>("7d");
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    supabase.rpc("staff_sales_dashboard", { p_period: period }).then(({ data, error }) => {
      if (!live) return;
      setLoading(false);
      if (error) return setError(errorMessage(error));
      setError(null);
      const d = data as Dashboard;
      setData({
        ...d,
        series: d.series.map((p) => ({ ...p, sales: num(p.sales), orders: num(p.orders) })),
        top: d.top.map((p) => ({ ...p, qty: num(p.qty), sales: num(p.sales) })),
      });
    });
    return () => { live = false; };
  }, [period]);

  const meta = PERIODS.find((p) => p.key === period)!;
  const t = data?.totals, p = data?.previous;
  const avg = t && num(t.orders) ? num(t.sales) / num(t.orders) : 0;
  const prevAvg = p && num(p.orders) ? num(p.sales) / num(p.orders) : 0;
  const topMax = useMemo(() => Math.max(1, ...(data?.top ?? []).map((x) => x.sales)), [data]);

  return (
    <div className="sales-page">
      <div className="page-head">
        <div>
          <h1 style={{ marginBottom: "0.2rem" }}>Sales</h1>
          <p className="muted small" style={{ margin: 0 }}>Online orders only, in UK time. Orders are paid when collected in store.</p>
        </div>
      </div>

      <div className="chips period-chips" role="group" aria-label="Period">
        {PERIODS.map((x) => (
          <button key={x.key} className={`chip ${period === x.key ? "active" : ""}`} aria-pressed={period === x.key} onClick={() => setPeriod(x.key)}>
            {x.label}
          </button>
        ))}
      </div>

      {error ? <div className="notice error">{error}</div> : null}
      {!data && loading ? <Spinner /> : null}

      {data && t && p ? (
        <div className={loading ? "is-loading" : ""}>
          <div className="stat-grid">
            <StatTile label="Sales" value={formatMoney(store, num(t.sales))} delta={change(num(t.sales), num(p.sales))} vs={meta.prev}
              note={`${formatMoney(store, num(t.collected))} collected · ${formatMoney(store, num(t.waiting))} not collected yet`} />
            <StatTile label="Orders" value={String(num(t.orders))} delta={change(num(t.orders), num(p.orders))} vs={meta.prev} />
            <StatTile label="Average order" value={formatMoney(store, avg)} delta={change(avg, prevAvg)} vs={meta.prev} />
            <StatTile label="Customers who ordered" value={String(num(t.customers))} delta={change(num(t.customers), num(p.customers))} vs={meta.prev}
              note={`${num(data.new_customers)} new account${num(data.new_customers) === 1 ? "" : "s"} in this period`} />
          </div>

          <div className="card chart-card">
            <div className="chart-head">
              <h2>Sales per {data.hourly ? "hour" : "day"}</h2>
              <button className="link-button small" onClick={() => setAsTable((v) => !v)}>{asTable ? "Show chart" : "Show as table"}</button>
            </div>
            {asTable ? (
              <div className="table-wrap chart-table">
                <table className="lines">
                  <thead><tr><th>{data.hourly ? "Hour" : "Day"}</th><th className="num">Orders</th><th className="num">Sales</th></tr></thead>
                  <tbody>
                    {data.series.map((d) => (
                      <tr key={d.t}><td>{bucketLabel(d.t, data.hourly, true)}</td><td className="num">{d.orders}</td><td className="num">{formatMoney(store, d.sales)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : num(t.orders) ? (
              <SalesChart data={data.series} hourly={data.hourly} store={store} />
            ) : (
              <div className="empty muted">No orders in this period.</div>
            )}
          </div>

          <div className="card chart-card">
            <div className="chart-head"><h2>Top products</h2><span className="muted small">by sales value</span></div>
            {data.top.length ? (
              <ol className="top-list">
                {data.top.map((x) => (
                  <li key={x.name}>
                    <span className="top-name">{x.name}</span>
                    <span className="top-bar" aria-hidden="true"><span style={{ width: `${(x.sales / topMax) * 100}%` }} /></span>
                    <span className="top-qty muted">{x.qty} sold</span>
                    <span className="top-sales">{formatMoney(store, x.sales)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="empty muted">No products sold in this period.</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
