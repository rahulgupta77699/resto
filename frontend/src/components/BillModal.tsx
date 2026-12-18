"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Bill, BillingSettings, RoundOrder, TableSession } from "@/lib/tableTypes";
import { AlertTriangleIcon, XIcon } from "./Icons";

const r2 = (n: number) => Math.round(n * 100) / 100;
const rupee = (n: number) => `₹${n.toFixed(2)}`;

export default function BillModal({
  session,
  rounds,
  unserved,
  onClose,
  onBilled,
}: {
  session: TableSession;
  rounds: RoundOrder[];
  unserved: number;
  onClose: () => void;
  onBilled: (bill: Bill) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [dType, setDType] = useState<"percent" | "flat">("percent");
  const [dValue, setDValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase
      .from("restaurant_settings")
      .select("gst_enabled, gst_percent, discount_enabled")
      .eq("restaurant_id", session.restaurant_id)
      .maybeSingle()
      .then(({ data, error: e }) => {
        if (e) return setError(e.message);
        setSettings({
          gst_enabled: !!data?.gst_enabled,
          gst_percent: Number(data?.gst_percent ?? 0),
          discount_enabled: !!data?.discount_enabled,
        });
      });
  }, [supabase, session.restaurant_id]);

  const wantsDiscount = !!settings?.discount_enabled && dValue.trim() !== "";

  const calc = useMemo(() => {
    const sub = r2(rounds.reduce((s, o) => s + Number(o.total), 0));
    const val = Number(dValue);
    let disc = 0;
    let bad = "";
    if (wantsDiscount) {
      if (!(val > 0)) bad = "Discount 0 se zyada hona chahiye (ya khali chhodo).";
      else if (dType === "percent") {
        if (val > 100) bad = "Discount 100% se zyada nahi ho sakta.";
        else disc = r2((sub * val) / 100);
      } else {
        if (val > sub) bad = "Discount bill se zyada nahi ho sakta.";
        else disc = r2(val);
      }
    }
    const gstPct = settings?.gst_enabled ? settings.gst_percent : 0;
    const gst = r2(((sub - disc) * gstPct) / 100);
    return { sub, disc, gst, gstPct, total: r2(sub - disc + gst), bad };
  }, [rounds, dValue, dType, wantsDiscount, settings]);

  async function generate() {
    if (calc.bad || !settings) return;
    setBusy(true);
    setError("");
    const { data, error: err } = await supabase.rpc("generate_bill", {
      p_session_id: session.id,
      p_discount_type: wantsDiscount ? dType : "none",
      p_discount_value: wantsDiscount ? Number(dValue) : 0,
    });
    setBusy(false);
    if (err) return setError(err.message);
    onBilled(data as Bill);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Checkout
            </p>
            <h2 className="text-base font-bold text-neutral-900">
              Bill · Table {session.table_number}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {unserved > 0 && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{unserved} round abhi served nahi hue. Wo bhi bill me judenge.</span>
          </div>
        )}

        <ul className="mt-4 divide-y divide-neutral-100 rounded-xl border border-neutral-200 text-sm">
          {rounds.map((o) => (
            <li key={o.id} className="px-3.5 py-2.5">
              <div className="flex justify-between font-bold text-neutral-900">
                <span>Round {o.round_no ?? "–"}</span>
                <span className="tabular-nums">{rupee(Number(o.total))}</span>
              </div>
              <p className="mt-0.5 text-xs text-neutral-500">
                {o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
              </p>
            </li>
          ))}
        </ul>

        {!settings && !error && (
          <p className="mt-4 text-center text-xs text-neutral-500">Settings load ho rahi hain…</p>
        )}

        {settings?.discount_enabled && (
          <div className="mt-4">
            <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
              Discount (optional)
            </label>
            <div className="mt-1.5 flex gap-2">
              <div className="flex overflow-hidden rounded-lg border border-neutral-200 text-sm font-bold">
                {(["percent", "flat"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDType(t)}
                    className={`px-3.5 py-2 ${
                      dType === t ? "bg-neutral-900 text-white" : "bg-white text-neutral-700"
                    }`}
                  >
                    {t === "percent" ? "%" : "₹"}
                  </button>
                ))}
              </div>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                value={dValue}
                onChange={(e) => setDValue(e.target.value)}
                placeholder={dType === "percent" ? "Jaise 10" : "Jaise 50"}
                className="min-w-0 flex-1 rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
              />
            </div>
            {calc.bad && <p className="mt-1 text-xs font-medium text-rose-600">{calc.bad}</p>}
          </div>
        )}

        <div className="mt-4 space-y-2 rounded-xl bg-neutral-50 p-4 text-sm">
          <div className="flex justify-between text-neutral-600">
            <span>Subtotal</span>
            <span className="tabular-nums font-medium">{rupee(calc.sub)}</span>
          </div>
          {calc.disc > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span className="tabular-nums font-medium">− {rupee(calc.disc)}</span>
            </div>
          )}
          {settings?.gst_enabled && (
            <div className="flex justify-between text-neutral-600">
              <span>GST ({calc.gstPct}%)</span>
              <span className="tabular-nums font-medium">{rupee(calc.gst)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-neutral-200 pt-2.5 text-base font-bold text-neutral-900">
            <span>Total</span>
            <span className="tabular-nums text-orange-600">{rupee(calc.total)}</span>
          </div>
        </div>

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            <AlertTriangleIcon className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          onClick={generate}
          disabled={busy || !settings || !!calc.bad}
          className="mt-4 h-11 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
        >
          {busy ? "Wait…" : "Bill banao aur table band karo"}
        </button>
        <p className="mt-2 text-center text-xs text-neutral-400">
          Bill bante hi ye table band ho jayega.
        </p>
      </div>
    </div>
  );
}
