"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore } from "@/lib/store-config";
import { formatMoney } from "@/lib/format";
import type { Order } from "@/lib/types";
import {
  addStaffAppManifest,
  disablePush,
  enablePush,
  isIOS,
  pushState,
  sendTestPush,
  type PushState,
} from "@/lib/push";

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

// On shop pages (staff viewing the shop) only the chime, card and pop-ups show; the settings
// bar and pill stay on the staff pages.
export default function OrderAlerts({ onShopPage = false }: { onShopPage?: boolean }) {
  const { store } = useStore();
  const [on, setOn] = useState<boolean | null>(null);
  const [pending, setPending] = useState<NewOrder[]>([]);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [panel, setPanel] = useState(false);
  const onRef = useRef(false);

  useEffect(() => {
    addStaffAppManifest();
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
        // The order row is created before its items, so the insert itself still says £0.
        // By the time this arrives the order is complete: read the real total before alerting.
        async (payload) => {
          const o = payload.new as NewOrder;
          const { data } = await supabase.from("orders").select("id, order_number, customer_name, total").eq("id", o.id).maybeSingle();
          alert((data as NewOrder | null) ?? o);
        },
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
      {!on && !onShopPage ? (
        <div className="alerts-off notice info" role="status">
          <span>🔕 New-order alerts are off on this device.</span>
          <button className="btn small" onClick={turnOn}>
            Turn on sound &amp; pop-ups
          </button>
        </div>
      ) : null}
      {!onShopPage && createPortal(
        <>
          <button
            className={`alerts-pill ${soundBlocked && on ? "blocked" : ""}`}
            onClick={() => setPanel((v) => !v)}
            aria-expanded={panel}
          >
            {!on
              ? "🔕 Order alerts off"
              : soundBlocked
                ? "🔇 Click anywhere to allow sound"
                : `🔔 Order alerts on${denied ? " (sound only)" : ""}`}
          </button>
          {panel ? (
            <AlertSettings
              soundOn={on}
              onSoundOn={turnOn}
              onSoundOff={turnOff}
              onClose={() => setPanel(false)}
            />
          ) : null}
        </>,
        document.body,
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

// The panel behind the "Order alerts" pill: sound on this screen, notifications when the site is
// closed (web push, per device) and the address order emails go to.
function AlertSettings({
  soundOn,
  onSoundOn,
  onSoundOff,
  onClose,
}: {
  soundOn: boolean;
  onSoundOn: () => void;
  onSoundOff: () => void;
  onClose: () => void;
}) {
  const [push, setPush] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [emails, setEmails] = useState("");
  const [savedEmails, setSavedEmails] = useState<string | null>(null);

  useEffect(() => {
    pushState().then(setPush).catch(() => setPush("unsupported"));
    supabase
      .from("order_alert_settings")
      .select("emails")
      .maybeSingle()
      .then(({ data }) => {
        setEmails(data?.emails ?? "");
        setSavedEmails(data?.emails ?? "");
      });
  }, []);

  async function run(fn: () => Promise<string | void>) {
    setBusy(true);
    setMsg(null);
    try {
      const m = await fn();
      if (m) setMsg(m);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const emailList = emails
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter(Boolean);
  const emailsValid = emailList.every((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));

  return (
    <div className="alerts-panel" role="dialog" aria-label="Order alerts">
      <div className="ap-head">
        <strong>Order alerts</strong>
        <button className="ot-x" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </div>

      <section>
        <h4>On this screen</h4>
        <p className="muted small">Chime and pop-up while a staff page is open.</p>
        {soundOn ? (
          <button className="btn small secondary" onClick={onSoundOff}>
            Turn off
          </button>
        ) : (
          <button className="btn small" onClick={onSoundOn}>
            Turn on
          </button>
        )}
      </section>

      <section>
        <h4>When the site is closed</h4>
        <p className="muted small">A notification on this phone, tablet or computer for every new order.</p>
        {push === null ? <p className="muted small">Checking…</p> : null}
        {push === "unsupported" ? (
          <p className="small">This browser can&apos;t show notifications when closed. Try Chrome, Edge or Safari.</p>
        ) : null}
        {push === "ios-install" ? (
          <p className="small">
            On {isIOS() && /iPad/.test(navigator.userAgent) ? "iPad" : "iPhone"}: tap <b>Share</b> → <b>Add to Home Screen</b>, open
            <b> Wickham Staff</b> from the home screen, sign in, then come back here.
          </p>
        ) : null}
        {push === "denied" ? (
          <p className="small">
            Notifications are blocked for this site. Allow them in the browser or phone settings, then reopen this panel.
          </p>
        ) : null}
        {push === "off" ? (
          <button className="btn small" disabled={busy} onClick={() => run(async () => setPush(await enablePush()))}>
            Turn on for this device
          </button>
        ) : null}
        {push === "on" ? (
          <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <span className="small ap-on">✓ On for this device</span>
            <button
              className="btn small"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const n = await sendTestPush();
                  return n ? `Test sent to ${n} device${n === 1 ? "" : "s"}. It should arrive in a few seconds.` : "No devices saved yet.";
                })
              }
            >
              Send test
            </button>
            <button className="btn small secondary" disabled={busy} onClick={() => run(async () => setPush(await disablePush()))}>
              Turn off
            </button>
          </div>
        ) : null}
      </section>

      <section>
        <h4>Email new orders to</h4>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const value = emailList.join(", ") || null;
              const { data: st } = await supabase.from("stores").select("id").limit(1).single();
              const { error } = await supabase
                .from("order_alert_settings")
                .upsert({ store_id: st?.id, emails: value, updated_at: new Date().toISOString() });
              if (error) throw error;
              setSavedEmails(value ?? "");
              return value ? "Saved. Every new order will be emailed there." : "Order emails turned off.";
            });
          }}
        >
          <input
            type="text"
            inputMode="email"
            placeholder="shop@example.com"
            value={emails}
            onChange={(e) => setEmails(e.target.value)}
            aria-label="Email addresses for new orders"
          />
          <button className="btn small" disabled={busy || !emailsValid || emails === (savedEmails ?? "")}>
            Save
          </button>
        </form>
        <p className="muted small">Several addresses? Separate them with commas.</p>
      </section>

      {msg ? <p className="small ap-msg">{msg}</p> : null}
    </div>
  );
}
