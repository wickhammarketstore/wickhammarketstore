/**
 * Customer bill (invoice) as a PDF, made in the browser so staff can download or print it and hand it over.
 * Store details (name, address, VAT number…) come from the store row; nothing store-specific here.
 */
import type { Order, Store } from "./types";
import { formatDateTime, formatMoney } from "./format";

const A4 = { w: 210, h: 297 };
const M = 18; // page margin, mm

/** Download the bill as "<store>-invoice-<number>.pdf". */
export async function downloadBill(store: Store, order: Order): Promise<void> {
  const doc = await makeBill(store, order);
  const slug = store.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  doc.save(`${slug}-invoice-${order.order_number}.pdf`);
}

/** Open the bill in a tab and bring up the print dialog. Pass a tab opened during the click (popup blockers). */
export async function printBill(store: Store, order: Order, tab?: Window | null): Promise<void> {
  const doc = await makeBill(store, order);
  doc.autoPrint();
  const url = doc.output("bloburl") as unknown as string;
  if (tab) tab.location.href = url;
  else window.open(url, "_blank");
}

export async function makeBill(store: Store, order: Order) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const money = (n: number) => formatMoney(store, n);
  const items = order.order_items ?? [];
  const charge = Number(order.service_charge) || 0;
  const itemsTotal = items.reduce((n, i) => n + i.quantity * Number(i.price_at_order), 0);
  const total = Number(order.total) || itemsTotal + charge;
  const right = A4.w - M;
  let y = M + 4;

  // Shop
  doc.setFont("helvetica", "bold").setFontSize(17).text(store.name, M, y);
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(70);
  y += 6;
  for (const line of [store.address, [store.phone, store.email].filter(Boolean).join("  ·  "), store.vat_number ? `VAT No: ${store.vat_number}` : null]) {
    if (!line) continue;
    doc.text(line, M, y);
    y += 4.6;
  }

  // Title and reference (right-hand side of the header)
  doc.setTextColor(0).setFont("helvetica", "bold").setFontSize(15).text("INVOICE", right, M + 4, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9.5);
  const when = order.collected_at ?? order.packed_at ?? order.created_at;
  const ref: [string, string][] = [
    ["Invoice no", String(order.order_number)],
    ["Date", formatDateTime(store, when)],
    ["Ordered", formatDateTime(store, order.created_at)],
    ["Customer", order.customer_name || "Customer"],
  ];
  ref.forEach(([k, v], i) => {
    const ry = M + 10 + i * 4.6;
    doc.setTextColor(110).text(k, right - 58, ry);
    doc.setTextColor(0).text(v, right, ry, { align: "right" });
  });

  y = Math.max(y, M + 10 + ref.length * 4.6) + 6;
  doc.setDrawColor(200).line(M, y, right, y);
  y += 7;

  // Items
  const col = { qty: M, item: M + 14, unit: right - 32, total: right };
  const head = () => {
    doc.setFont("helvetica", "bold").setFontSize(9.5);
    doc.text("Qty", col.qty, y);
    doc.text("Item", col.item, y);
    doc.text("Unit price", col.unit, y, { align: "right" });
    doc.text("Total", col.total, y, { align: "right" });
    y += 2.5;
    doc.setDrawColor(220).line(M, y, right, y);
    y += 5;
    doc.setFont("helvetica", "normal");
  };
  head();
  for (const i of items) {
    const name = doc.splitTextToSize(i.product_name, col.unit - col.item - 22) as string[];
    const rowH = name.length * 4.4 + 1.6;
    if (y + rowH > A4.h - 45) {
      doc.addPage();
      y = M + 4;
      head();
    }
    const unit = Number(i.price_at_order);
    doc.text(String(i.quantity), col.qty, y);
    doc.text(name, col.item, y);
    doc.text(money(unit), col.unit, y, { align: "right" });
    doc.text(money(unit * i.quantity), col.total, y, { align: "right" });
    y += rowH;
  }

  // Totals
  y += 2;
  doc.setDrawColor(200).line(col.unit - 30, y, right, y);
  y += 6;
  const sum = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(bold ? 12 : 9.5);
    doc.text(label, col.unit - 30, y);
    doc.text(value, right, y, { align: "right" });
    y += bold ? 7 : 5;
  };
  sum("Items", money(itemsTotal));
  if (charge > 0) sum("Service charge", money(charge));
  sum("Total", money(total), true);

  // Notes
  y += 4;
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(80);
  doc.text("All prices include VAT at the applicable rate.", M, y);
  y += 4.6;
  doc.text(order.status === "collected" ? "Paid in store on collection." : "Payment is taken in store when you collect.", M, y);
  doc.setFontSize(10).setTextColor(0).text(`Thank you for shopping at ${store.name}.`, A4.w / 2, A4.h - 16, { align: "center" });
  return doc;
}
