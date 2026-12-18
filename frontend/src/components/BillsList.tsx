"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Bill } from "@/lib/tableTypes";
import BillView from "@/components/BillView";
import { AlertTriangleIcon, PrinterIcon, RefreshCwIcon } from "./Icons";

const COLS =
  "id, restaurant_id, bill_no, table_number, restaurant_name, rounds, subtotal, discount_type, discount_value, discount_amount, gst_applied, gst_percent, gst_amount, total, created_at";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function BillsList({ restaurantId }: { restaurantId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Bill | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from("bills")
      .select(COLS)
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (e) setError(e.message);
    else {
      setError("");
      setBills((data ?? []) as Bill[]);
    }
    setLoading(false);
  }, [supabase, restaurantId]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
          {bills.length} bills (latest 100)
        </p>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
        >
          <RefreshCwIcon className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && <div className="h-40 animate-pulse rounded-xl bg-white" />}

      {!loading && bills.length === 0 && !error && (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          Abhi koi bill nahi bana.
        </div>
      )}

      {!loading && bills.length > 0 && (
        <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
          {bills.map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-neutral-900">Bill #{b.bill_no}</span>
                  <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
                    Table {b.table_number}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-neutral-500">
                  {fmt(b.created_at)}
                  {b.discount_amount > 0 ? ` · Discount ₹${Number(b.discount_amount).toFixed(2)}` : ""}
                  {b.gst_applied ? ` · GST ₹${Number(b.gst_amount).toFixed(2)}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="tabular-nums text-sm font-bold text-neutral-900">
                  ₹{Number(b.total).toFixed(2)}
                </span>
                <button
                  onClick={() => setOpen(b)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  <PrinterIcon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">View / Print</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {open && <BillView bill={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
