"use client";

/**
 * An animated receipt printer: the order's receipt feeds out line by line, and can be pulled
 * down to tear it off. Adapted for this site from "Receipt Printer" by @emiralbayrak038 on
 * 21st.dev: no tip or sales tax (UK prices include VAT), the store's service charge and VAT
 * number instead, the store's colours, and plain CSS (classes .rp-* in globals.css) because this
 * site does not use Tailwind. The real bill is still the PDF in lib/bill.ts.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, animate, motion, useInView, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import type { Order, Store } from "@/lib/types";
import { formatDateTime, formatMoney } from "@/lib/format";

type Phase = "idle" | "printing" | "printed" | "torn" | "leaving";

const TEAR = 74; // px of pulling before the paper gives
const HOLD = 0.24; // how much it follows until then
const REST = { y: 30, r: -2.2 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const TEETH_DOWN = "conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg)";
const TEETH_UP = "conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg)";

/** The motor: one line, a breath, the next line. */
function feedFor(lines: number) {
  const at = [0];
  const times = [0];
  const weight = Array.from({ length: lines }, (_, i) => 1 + ((i * 7) % 5) * 0.13 + (i === 4 || i === Math.floor(lines * 0.55) ? 0.9 : 0));
  const sum = weight.reduce((a, b) => a + b, 0);
  let t = 0;
  weight.forEach((w, i) => {
    at.push((i + 1) / lines, (i + 1) / lines);
    times.push((t + Math.min(0.62, w * 0.6)) / sum, i === lines - 1 ? 1 : (t + w) / sum);
    t += w;
  });
  return { at, times };
}

export function ReceiptPrinter({
  store,
  order,
  autoPrint = true,
  message = "Thank you for shopping local",
  onTear,
}: {
  store: Store;
  order: Order;
  autoPrint?: boolean;
  message?: string;
  onTear?: () => void;
}) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const seen = useInView(root, { once: true, amount: 0.35 });
  const [phase, setPhase] = useState<Phase>("idle");
  const now = useRef<Phase>("idle");
  const go = (p: Phase) => {
    now.current = p;
    setPhase(p);
  };

  const items = order.order_items ?? [];
  const money = (v: number) => formatMoney(store, v);
  const plain = (v: number) => v.toFixed(2);
  const charge = Number(order.service_charge) || 0;
  const subtotal = items.reduce((s, i) => s + i.quantity * Number(i.price_at_order), 0);
  const total = Number(order.total) || subtotal + charge;
  const orderNo = String(order.order_number);
  const seed = [...orderNo].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7); // each order gets its own bars
  const when = order.collected_at ?? order.packed_at ?? order.created_at;
  const paid = order.status === "collected";
  const feed = feedFor(Math.max(12, items.length + 14));

  /* ---- Paper ---- */
  const fed = useMotionValue(0); // 0 inside the printer, 1 fully out
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const r = useMotionValue(0);
  const fade = useMotionValue(1);
  const grip = useMotionValue(0); // 1 while the teeth still hold, 0 once the hand has it
  const paper = useTransform([fed, x, y, r], ([f, dx, dy, deg]: number[]) => `translate(${dx.toFixed(2)}px, calc(${((f - 1) * 100).toFixed(2)}% + ${dy.toFixed(2)}px)) rotate(${deg.toFixed(2)}deg)`);

  const print = useCallback(() => {
    if (now.current !== "idle") return;
    if (reduce) {
      fed.set(1);
      return go("printed");
    }
    go("printing");
    animate(fed, feed.at, { duration: 2.3, times: feed.times, ease: "linear", onComplete: () => go("printed") });
  }, [fed, reduce, feed.at, feed.times]);

  const started = useRef(false);
  useEffect(() => {
    if (!autoPrint || !seen || started.current) return;
    const id = window.setTimeout(() => {
      started.current = true;
      print();
    }, 350);
    return () => window.clearTimeout(id);
  }, [autoPrint, seen, print]);

  const settle = (vx = 0, vy = 0) => {
    const s = reduce ? { duration: 0 } : { type: "spring" as const, duration: 0.55, bounce: 0.24 };
    animate(y, REST.y, { ...s, velocity: vy });
    animate(x, 0, { ...s, velocity: vx });
    animate(r, REST.r, s);
  };
  const tear = () => {
    go("torn");
    if ("vibrate" in navigator) navigator.vibrate?.([8, 14, 12]);
    onTear?.();
  };
  const next = () => {
    go("leaving");
    const out = { duration: reduce ? 0.12 : 0.24, ease: [0.4, 0, 0.8, 0.6] as [number, number, number, number] };
    if (!reduce) animate(y, REST.y + 90, out);
    animate(fade, 0, {
      ...out,
      onComplete: () => {
        fed.set(0);
        x.set(0);
        y.set(0);
        r.set(0);
        fade.set(1);
        go("idle");
      },
    });
  };

  /* ---- Pull ---- */
  const drag = useRef<{ id: number; sx: number; sy: number; bx: number; by: number; dx: number; dy: number; free: boolean; held: number } | null>(null);
  const follow = () => {
    const d = drag.current;
    if (!d) return;
    if (!d.free) {
      // The cutter holds the top edge: the paper only gives a little, and leans toward the hand
      const pull = d.dy < 0 ? d.dy * 0.06 : d.dy * HOLD;
      y.set(pull);
      x.set(d.dx * 0.03);
      r.set(clamp(-d.dx * 0.014 * clamp(d.dy / TEAR, 0, 1), -2.4, 2.4));
    } else {
      const g = grip.get();
      y.set(d.by + d.dy - g * d.held);
      x.set(d.bx + d.dx * (1 - g * 0.97));
      r.set(clamp(d.dx * 0.035, -9, 9) * (1 - g) + r.get() * g);
    }
  };
  useMotionValueEvent(grip, "change", follow);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((phase !== "printed" && phase !== "torn") || drag.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    [x, y, r].forEach((m) => m.stop());
    grip.stop();
    grip.set(0);
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, bx: x.get(), by: phase === "torn" ? y.get() : 0, dx: 0, dy: 0, free: phase === "torn", held: 0 };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.sx;
    d.dy = e.clientY - d.sy;
    if (!d.free && d.dy > TEAR) {
      d.held = d.dy * (1 - HOLD);
      d.free = true;
      grip.set(1);
      if (reduce) grip.set(0);
      else animate(grip, 0, { type: "spring", duration: 0.32, bounce: 0.2 });
      tear();
    }
    follow();
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    grip.stop();
    if (d.free) return settle(x.getVelocity(), y.getVelocity());
    const s = { type: "spring" as const, duration: 0.4, bounce: 0.3 };
    animate(y, 0, s);
    animate(x, 0, s);
    animate(r, 0, s);
  };

  const action = { idle: "Print receipt", printing: "Printing", printed: "Tear off", torn: "Print again", leaving: "Print again" }[phase];
  const press = () => {
    if (phase === "idle") print();
    else if (phase === "printed") {
      tear();
      settle(0, 260);
    } else if (phase === "torn") next();
  };
  const status = { idle: "Ready", printing: "Printing", printed: "Pull to tear", torn: "Thank you", leaving: "Ready" }[phase];
  const out = phase === "printed" || phase === "torn";
  const cut = phase === "torn" || phase === "leaving";

  return (
    <div ref={root} className="rp">
      {/* ------------------------------ Printer ------------------------------ */}
      <motion.div
        className="rp-body"
        animate={{ y: phase === "printing" && !reduce ? [0, 0.7, 0, 0.5, 0] : 0 }}
        transition={phase === "printing" ? { duration: 0.22, repeat: Infinity, ease: "linear" } : { duration: 0.1 }}
      >
        <div className="rp-screen">
          <div>
            <p className="rp-label">Order #{orderNo}</p>
            <p className="rp-total">{money(total)}</p>
          </div>
          <p role="status" className="rp-status">
            {status}
            <span aria-hidden className={`rp-led ${phase === "printing" ? "busy" : ""}`} />
          </p>
        </div>
        <button type="button" onClick={press} aria-disabled={phase === "printing" || phase === "leaving"} className={`rp-btn ${phase === "printing" ? "busy" : ""}`}>
          <AnimatePresence initial={false}>
            <motion.span
              key={action}
              className="rp-btn-label"
              initial={{ opacity: 0, y: reduce ? 0 : 10, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: reduce ? 0 : -10, filter: "blur(3px)" }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            >
              {action}
            </motion.span>
          </AnimatePresence>
        </button>

        {/* Slot, with the stub that stays behind after tearing */}
        <div aria-hidden className="rp-slot">
          {cut && <span className="rp-stub" style={{ mask: `${TEETH_DOWN} 50%/9px 100%`, WebkitMask: `${TEETH_DOWN} 50%/9px 100%` }} />}
        </div>
      </motion.div>

      {/* ------------------------------- Paper ------------------------------- */}
      <div className="rp-paperwrap" style={{ clipPath: "inset(0 -80px -260px -80px)" }}>
        <motion.div
          role="group"
          aria-label={`Receipt for order ${orderNo}`}
          aria-hidden={!out}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{ transform: paper, opacity: fade, transformOrigin: "50% 0%", touchAction: phase === "printed" ? "none" : "pan-y" }}
          className={`rp-paper ${out ? "grab" : ""}`}
        >
          <div className="rp-shadow">
            {/* Until it is torn there is more paper on the roll */}
            {!cut && <span aria-hidden className="rp-roll" />}
            <div
              className="rp-sheet"
              style={
                cut
                  ? { mask: `${TEETH_UP} top/9px 51% repeat-x,${TEETH_DOWN} bottom/9px 51% repeat-x`, WebkitMask: `${TEETH_UP} top/9px 51% repeat-x,${TEETH_DOWN} bottom/9px 51% repeat-x` }
                  : { mask: `${TEETH_DOWN} 50%/9px 100%`, WebkitMask: `${TEETH_DOWN} 50%/9px 100%` }
              }
            >
              <p className="rp-store">{store.name}</p>
              {store.address ? <p className="rp-center">{store.address}</p> : null}
              {store.vat_number ? <p className="rp-center">VAT No {store.vat_number}</p> : null}
              <div className="rp-rule" />
              <p className="rp-line">
                <span>Order {orderNo}</span>
                <span>{order.customer_name || "Customer"}</span>
              </p>
              <p>{formatDateTime(store, when)}</p>
              <div className="rp-rule" />
              {items.map((i) => (
                <p key={i.id} className="rp-line">
                  <span className="rp-trunc">
                    {i.quantity} {i.product_name}
                  </span>
                  <span className="rp-num">{plain(i.quantity * Number(i.price_at_order))}</span>
                </p>
              ))}
              <div className="rp-rule" />
              <p className="rp-line">
                <span>Items</span>
                <span className="rp-num">{plain(subtotal)}</span>
              </p>
              {charge > 0 ? (
                <p className="rp-line">
                  <span>Service charge</span>
                  <span className="rp-num">{plain(charge)}</span>
                </p>
              ) : null}
              <p className="rp-line rp-grand">
                <span>Total</span>
                <span className="rp-num">{money(total)}</span>
              </p>
              <p className="rp-center rp-small">Prices include VAT</p>
              <p className="rp-center rp-small">{paid ? "Paid in store" : "Pay in store when you collect"}</p>
              <svg viewBox="0 0 220 34" preserveAspectRatio="none" className="rp-barcode" aria-hidden>
                {Array.from({ length: 55 }, (_, i) => (
                  <rect key={i} x={i * 4} width={[1.3, 2.6, 1.3, 3.2, 0, 2][(i * 13 + seed + ((i * i) % 7)) % 6]} height={34} fill="#2a2926" />
                ))}
              </svg>
              <p className="rp-center" style={{ marginTop: 8 }}>{message}</p>
            </div>
          </div>
        </motion.div>
        <span aria-hidden className={`rp-feedshade ${phase === "idle" || cut ? "off" : ""}`} />
      </div>
    </div>
  );
}

export default ReceiptPrinter;
