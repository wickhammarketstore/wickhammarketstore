"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/lib/supabase";
import { useStore } from "@/lib/store-config";
import { formatMoney } from "@/lib/format";
import type { Order } from "@/lib/types";

// New-order alerts for staff: a chime, an on-screen card and (if allowed) a browser notification,
// on every staff page. The chime repeats until someone opens or dismisses the order, so a busy
// shop doesn't miss one. Browsers only play sound after a click on the page, so alerts are
// switched on with a button (remembered on this device).

const PREF = "wms-order-alerts";
const REPEAT_MS = 30_000;

type NewOrder = Pick<Order, "id" | "order_number" | "customer_name" | "total">;

let ctx: AudioContext | null = null;
function audio() {
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AC) ctx = new AC();
  }
  return ctx;
}

// Three rising bell notes, played twice.
function chime() {
  const a = audio();
  if (!a) return;
  if (a.state === "suspended") a.resume().catch(() => {});
  const t0 = a.currentTime + 0.05;
  [0, 0.75].forEach((rep) =>
    [659.25, 830.61, 987.77].forEach((f, i) => {
      const t = t0 + rep + i * 0.16;
      const o = a.createOscillator(),
        g = a.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + 0.65);
    }),
  );
}

const canNotify = () =>
  typeof window !== "undefined" && "Notification" in window;

export default function OrderAlerts() {
  const { store } = useStore();
  const [on, setOn] = useState<boolean | null>(null);
  const [pending, setPending] = useState<NewOrder[]>([]);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const onRef = useRef(false);

  useEffect(() => {
    const v = localStorage.getItem(PREF) === "on";
    setOn(v);
    onRef.current = v;
  }, []);

  // A reload loses the browser's "user clicked" permission for sound: the first click or key
  // anywhere on the page brings it back.
  useEffect(() => {
    if (!on) return;
    const unlock = () => {
      const a = audio();
      if (a && a.state === "suspended")
        a.resume()
          .then(() => setSoundBlocked(false))
          .catch(() => {});
      else setSoundBlocked(false);
    };
    const a = audio();
    setSoundBlocked(!!a && a.state === "suspended");
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [on]);

  const notify = useCallback(
    (o: NewOrder) => {
      if (!canNotify() || Notification.permission !== "granted") return;
      try {
        const n = new Notification(`New order #${o.order_number}`, {
          body: `${o.customer_name || "Customer"} · ${formatMoney(store, o.total)}`,
          tag: `order-${o.id}`,
          requireInteraction: true,
        });
        n.onclick = () => {
          window.focus();
          window.location.href = `/admin/orders/${o.id}`;
          n.close();
        };
      } catch {
        // Some mobile browsers only allow notifications from a service worker; the chime and card still show.
      }
    },
    [store],
  );

  useEffect(() => {
    const alert = (o: NewOrder) => {
      if (!onRef.current) return;
      setPending((p) => (p.some((x) => x.id === o.id) ? p : [...p, o]));
      chime();
      notify(o);
    };
    const channel = supabase
      .channel("order-alerts")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => alert(payload.new as NewOrder),
      )
      .subscribe();
    // Local development only: lets a test show an alert without placing a real order.
    if (process.env.NODE_ENV === "development")
      (
        window as unknown as { __testOrderAlert?: typeof alert }
      ).__testOrderAlert = alert;
    return () => {
      supabase.removeChannel(channel);
    };
  }, [notify]);

  // Keep ringing while orders are waiting to be seen.
  useEffect(() => {
    if (!pending.length) return;
    const id = setInterval(() => onRef.current && chime(), REPEAT_MS);
    return () => clearInterval(id);
  }, [pending.length]);

  // Flash a bell in the tab title so a background tab is noticed. It's a prefix, so the page's
  // own title (which can change meanwhile) is kept underneath.
  useEffect(() => {
    const strip = (t: string) => t.replace(/^🔔 \d+ new orders? · /, "");
    if (!pending.length) {
      document.title = strip(document.title);
      return;
    }
    const msg = `🔔 ${pending.length} new order${pending.length > 1 ? "s" : ""} · `;
    let flip = false;
    const id = setInterval(() => {
      flip = !flip;
      const base = strip(document.title);
      document.title = flip ? msg + base : base;
    }, 1000);
    return () => {
      clearInterval(id);
      document.title = strip(document.title);
    };
  }, [pending.length]);

  async function turnOn() {
    const a = audio();
    if (a && a.state === "suspended") await a.resume().catch(() => {});
    if (canNotify() && Notification.permission === "default")
      await Notification.requestPermission().catch(() => {});
    localStorage.setItem(PREF, "on");
    onRef.current = true;
    setOn(true);
    setSoundBlocked(false);
    chime();
  }

  function turnOff() {
    if (!window.confirm("Turn off new-order alerts on this device?")) return;
    localStorage.setItem(PREF, "off");
    onRef.current = false;
    setOn(false);
    setPending([]);
  }

  const dismiss = (id: string) =>
    setPending((p) => p.filter((x) => x.id !== id));

  if (on === null) return null;
  const denied = canNotify() && Notification.permission === "denied";

  return (
    <>
      {!on ? (
        <div className="alerts-off notice info" role="status">
          <span>🔕 New-order alerts are off on this device.</span>
          <button className="btn small" onClick={turnOn}>
            Turn on sound &amp; pop-ups
          </button>
        </div>
      ) : (
        createPortal(
          <button
            className={`alerts-pill ${soundBlocked ? "blocked" : ""}`}
            onClick={soundBlocked ? undefined : turnOff}
            title={
              soundBlocked
                ? "Click anywhere to allow sound"
                : "Turn order alerts off"
            }
          >
            {soundBlocked
              ? "🔇 Click anywhere to allow sound"
              : `🔔 Order alerts on${denied ? " (sound only)" : ""}`}
          </button>,
          document.body,
        )
      )}
      {pending.length
        ? createPortal(
            <div className="order-toasts" role="alert" aria-live="assertive">
              {pending.map((o) => (
                <div key={o.id} className="order-toast">
                  <div className="ot-head">
                    <span className="ot-bell" aria-hidden>
                      🔔
                    </span>
                    <strong>New order #{o.order_number}</strong>
                    <button
                      className="ot-x"
                      aria-label="Dismiss"
                      onClick={() => dismiss(o.id)}
                    >
                      ×
                    </button>
                  </div>
                  <div className="ot-body">
                    {o.customer_name || "Customer"} ·{" "}
                    {formatMoney(store, o.total)}
                  </div>
                  <a
                    className="btn small"
                    href={`/admin/orders/${o.id}`}
                    onClick={() => dismiss(o.id)}
                  >
                    Open order
                  </a>
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
