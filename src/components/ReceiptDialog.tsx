"use client";

import { useEffect, useRef, useState } from "react";
import type { Order, Store } from "@/lib/types";
import { downloadBill, printBill } from "@/lib/bill";
import { ReceiptPrinter } from "./ReceiptPrinter";

/**
 * "Receipt" button plus a dialog with the animated receipt and the real actions: download the
 * PDF bill or print it. Used on the customer's My orders page and on the staff order page.
 */
export function ReceiptButton({ store, order, label = "Receipt", className = "btn secondary" }: { store: Store; order: Order; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? <ReceiptDialog store={store} order={order} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ReceiptDialog({ store, order, onClose }: { store: Store; order: Order; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState<"download" | "print" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    // No close() on cleanup: React's dev double-run would close it (and unmount it) at once;
    // removing the element ends the modal anyway.
    if (d && !d.open) d.showModal();
  }, []);

  async function run(kind: "download" | "print") {
    setBusy(kind);
    setError(null);
    // Open the print tab now, while the click still counts, or the browser blocks it.
    const tab = kind === "print" ? window.open("", "_blank") : null;
    try {
      if (kind === "download") await downloadBill(store, order);
      else await printBill(store, order, tab);
    } catch (e) {
      tab?.close();
      setError(`Sorry, the bill could not be made: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <dialog
      ref={ref}
      className="rp-dialog"
      aria-label={`Receipt for order ${order.order_number}`}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="rp-dialog-inner">
        <button type="button" className="rp-close" aria-label="Close" onClick={() => ref.current?.close()}>
          ×
        </button>
        <ReceiptPrinter store={store} order={order} />
        <div className="rp-actions">
          <button type="button" className="btn" disabled={!!busy} onClick={() => run("download")}>
            {busy === "download" ? "Preparing…" : "Download PDF"}
          </button>
          <button type="button" className="btn secondary" disabled={!!busy} onClick={() => run("print")}>
            {busy === "print" ? "Preparing…" : "Print"}
          </button>
        </div>
        {error ? <div className="notice error">{error}</div> : null}
      </div>
    </dialog>
  );
}
