"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store-config";
import { Signpost } from "./Signpost";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** "7am", "9.30pm", "21:00" -> minutes after midnight. */
function toMinutes(t: string): number | null {
  const m = t.trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  if (m[3] === "pm" && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  return h * 60 + Number(m[2] ?? 0);
}

/**
 * Reads lines like "Monday – Saturday: 7am – 9pm" or "Sunday: 8am – 9pm" and says whether the shop
 * is open now (UK time). Returns null when the hours aren't in a form it understands.
 */
function openNow(lines: string[], now: Date): { open: boolean; until?: string } | null {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const today = DAYS.indexOf(get("weekday").toLowerCase());
  const mins = Number(get("hour")) * 60 + Number(get("minute"));
  let understood = false;
  for (const line of lines) {
    const [days, ...rest] = line.split(":");
    const times = rest.join(":").split(/[–—-]|\bto\b/).map((s) => s.trim());
    const range = days.toLowerCase().split(/[–—-]|\bto\b/).map((s) => DAYS.findIndex((d) => d.startsWith(s.trim().slice(0, 3))));
    if (range.some((d) => d < 0) || times.length !== 2) continue;
    const [from, to] = [toMinutes(times[0]), toMinutes(times[1])];
    if (from == null || to == null) continue;
    understood = true;
    const [a, b] = [range[0], range[range.length - 1]];
    const coversToday = a <= b ? today >= a && today <= b : today >= a || today <= b;
    if (coversToday) return mins >= from && mins < to ? { open: true, until: times[1] } : { open: false };
  }
  return understood ? { open: false } : null;
}

/** Whether the shop is open right now (updates every minute). Null until mounted or if the hours can't be read. */
export function useOpenStatus() {
  const { store } = useStore();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const hours = (store?.opening_hours ?? "").split(/\r?\n/).filter(Boolean);
  return now ? openNow(hours, now) : null;
}

/** "Open now · until 9pm" / "Closed now" pill. */
export function OpenChip({ withTime = true }: { withTime?: boolean }) {
  const status = useOpenStatus();
  if (!status) return null;
  return (
    <span className={`open-chip ${status.open ? "is-open" : "is-closed"}`} role="status">
      <span className="open-dot" aria-hidden="true" />
      {status.open ? (withTime ? `Open now · until ${status.until}` : "Open now") : "Closed now"}
    </span>
  );
}

/** Find us: signpost beside the heading and address, opening hours with a live open/closed label, the map, contact buttons. */
export function VisitUs() {
  const { store } = useStore();
  if (!store) return null;
  const hours = (store.opening_hours ?? "").split(/\r?\n/).filter(Boolean);
  const mapSrc = store.address
    ? `https://www.google.com/maps?q=${encodeURIComponent(store.address)}&z=16&output=embed`
    : null;

  return (
    <div className="visit" id="find-us">
      <div className="visit-info">
        <div className="visit-where">
          <Signpost />
          <div className="visit-where-text">
            <h2 className="section-title left">Find us</h2>
            {store.address ? (
              <address className="visit-address">
                <strong>{store.name}</strong>
                <span>{store.address}</span>
              </address>
            ) : null}
          </div>
        </div>
        {hours.length ? (
          <div className="hours">
            <div className="hours-head">
              <h3>Opening hours</h3>
              <OpenChip />
            </div>
            <dl className="hours-list">
              {hours.map((line) => {
                const [days, ...rest] = line.split(":");
                return (
                  <div key={line}>
                    <dt>{rest.length ? days.trim() : ""}</dt>
                    <dd>{rest.length ? rest.join(":").trim() : line}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ) : null}
        <div className="visit-actions">
          {store.map_url ? (
            <a className="btn" href={store.map_url} target="_blank" rel="noopener noreferrer">
              Get directions
            </a>
          ) : null}
          {store.phone ? (
            <a className="btn btn-outline" href={`tel:${store.phone.replace(/[^\d+]/g, "")}`}>
              Call store
            </a>
          ) : null}
          {store.email ? (
            <a className="btn btn-outline visit-email" href={`mailto:${store.email}`}>
              Email {store.email}
            </a>
          ) : null}
        </div>
      </div>
      {mapSrc ? (
        <div className="visit-map">
          <iframe
            title={`Map showing ${store.name}`}
            src={mapSrc}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      ) : null}
    </div>
  );
}
