"use client";

import { createPortal } from "react-dom";
import { Bill } from "@/lib/tableTypes";
import { PrinterIcon } from "./Icons";

const rupee = (n: number) => `₹${Number(n).toFixed(2)}`;

export default function BillView({ bill, onClose }: { bill: Bill; onClose: () => void }) {
  if (typeof document === "undefined") return null;

  const merged = new Map<string, { name: string; price: number; qty: number }>();
  bill.rounds.forEach((r) =>
    r.items.forEach((i) => {
      const key = `${i.id}-${i.price}`;
      const cur = merged.get(key) ?? { name: i.name, price: Number(i.price), qty: 0 };
      cur.qty += i.qty;
      merged.set(key, cur);
    })
  );
  const lines = [...merged.values()];

  const when = new Date(bill.created_at).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return createPortal(
    <div
      className="bill-overlay fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      onClick={onClose}
    >
      <style>{`
        @media print {
          body > *:not(.bill-overlay) { display: none !important; }
          .bill-overlay { position: static !important; display: block !important; background: none !important; padding: 0 !important; overflow: visible !important; }
          .bill-paper { width: 80mm !important; max-width: 80mm !important; margin: 0 auto !important; box-shadow: none !important; border-radius: 0 !important; padding: 0 !important; }
          .no-print { display: none !important; }
          @page { margin: 4mm; }
        }
      `}</style>

      <div
        className="bill-paper w-full max-w-sm rounded-2xl bg-white p-6 text-sm text-neutral-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-center">
          <h2 className="text-lg font-bold">{bill.restaurant_name}</h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Bill #{bill.bill_no} · Table {bill.table_number}
          </p>
          <p className="text-xs text-neutral-500">{when}</p>
        </div>

        <div className="my-3.5 border-t border-dashed border-neutral-300" />

        <table className="w-full text-left">
          <thead>
            <tr className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
              <th className="pb-1.5">Item</th>
              <th className="pb-1.5 text-right">Qty</th>
              <th className="pb-1.5 text-right">Rate</th>
              <th className="pb-1.5 text-right">Amt</th>
            </tr>
          </thead>
          <tbody className="tabular-nums text-[13px]">
            {lines.map((l, idx) => (
              <tr key={idx} className="align-top">
                <td className="py-1 pr-2 font-medium">{l.name}</td>
                <td className="py-1 text-right text-neutral-600">{l.qty}</td>
                <td className="py-1 text-right text-neutral-600">{l.price.toFixed(2)}</td>
                <td className="py-1 text-right font-semibold">{(l.qty * l.price).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="my-3.5 border-t border-dashed border-neutral-300" />

        <div className="tabular-nums space-y-1 text-[13px]">
          <div className="flex justify-between text-neutral-600">
            <span>Subtotal</span>
            <span>{rupee(bill.subtotal)}</span>
          </div>
          {bill.discount_amount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>
                Discount
                {bill.discount_type === "percent" ? ` (${Number(bill.discount_value)}%)` : ""}
              </span>
              <span>- {rupee(bill.discount_amount)}</span>
            </div>
          )}
          {bill.gst_applied && (
            <div className="flex justify-between text-neutral-600">
              <span>GST ({Number(bill.gst_percent)}%)</span>
              <span>{rupee(bill.gst_amount)}</span>
            </div>
          )}
        </div>

        <div className="my-2.5 border-t border-neutral-900" />
        <div className="tabular-nums flex justify-between text-base font-bold">
          <span>Total</span>
          <span>{rupee(bill.total)}</span>
        </div>
        <div className="mt-3.5 border-t border-dashed border-neutral-300" />
        <p className="mt-2.5 text-center text-xs text-neutral-500">Dhanyavaad! Phir aaiyega.</p>

        <div className="no-print mt-5 flex gap-2.5">
          <button
            onClick={onClose}
            className="flex-1 rounded-lg border border-neutral-200 bg-white py-2.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            Close
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-orange-600 py-2.5 text-xs font-semibold text-white hover:bg-orange-700"
          >
            <PrinterIcon className="h-4 w-4" />
            <span>Print bill</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
