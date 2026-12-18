"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { RoundOrder, RoundStatus, STATUS_FLOW, STATUS_LABEL, STATUS_STYLE } from "@/lib/tableTypes";
import { AlertTriangleIcon, ChevronLeftIcon, ChevronRightIcon } from "./Icons";

const ACCENT_BORDER: Record<string, string> = {
  pending: "border-l-amber-500",
  preparing: "border-l-sky-500",
  served: "border-l-emerald-500",
  verification_pending: "border-l-neutral-400",
  cancelled: "border-l-rose-500",
};

export default function RoundCard({
  order,
  changedBy,
  onChanged,
  showTable = false,
}: {
  order: RoundOrder;
  changedBy: "dashboard" | "waiter";
  onChanged: () => void;
  showTable?: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const idx = STATUS_FLOW.indexOf(order.status as RoundStatus);
  const prev = idx > 0 ? STATUS_FLOW[idx - 1] : null;
  const next = idx >= 0 && idx < STATUS_FLOW.length - 1 ? STATUS_FLOW[idx + 1] : null;

  async function move(target: RoundStatus, back: boolean) {
    if (back) {
      const ok = window.confirm(
        `Round ${order.round_no} ko wapas "${STATUS_LABEL[target]}" pe le jana hai?`
      );
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    const { error: err } = await supabase.rpc("change_order_status", {
      p_order_id: order.id,
      p_new_status: target,
      p_by: changedBy,
    });
    setBusy(false);
    if (err) return setError(err.message);
    onChanged();
  }

  return (
    <div
      className={`rounded-xl border border-neutral-200 border-l-4 bg-white p-3.5 ${
        ACCENT_BORDER[order.status] ?? "border-l-neutral-300"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {showTable && (
            <span className="rounded-md bg-neutral-900 px-2 py-0.5 text-xs font-bold text-white">
              T{order.table_number}
            </span>
          )}
          <h4 className="text-sm font-bold text-neutral-900">Round {order.round_no ?? "–"}</h4>
          <span className="text-xs text-neutral-400">
            {new Date(order.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
        <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[order.status]}`}>
          {STATUS_LABEL[order.status]}
        </span>
      </div>

      <ul className="mt-2.5 divide-y divide-neutral-100 text-sm">
        {order.items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-2 py-1.5 first:pt-0 last:pb-0">
            <span className="text-neutral-800">
              <span className="mr-1.5 font-mono text-xs font-bold text-orange-600">{i.qty}×</span>
              <span className="font-medium">{i.name}</span>
            </span>
            <span className="tabular-nums text-xs font-medium text-neutral-500">₹{i.qty * i.price}</span>
          </li>
        ))}
      </ul>

      <div className="mt-2.5 flex items-center justify-between border-t border-neutral-100 pt-2 text-xs font-bold text-neutral-900">
        <span className="uppercase tracking-wider text-neutral-400">Total</span>
        <span className="tabular-nums text-sm">₹{order.total}</span>
      </div>

      {error && (
        <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
          <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {(prev || next) && (
        <div className="mt-3 flex gap-2">
          {prev && (
            <button
              onClick={() => move(prev, true)}
              disabled={busy}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-600 transition hover:bg-neutral-50 disabled:opacity-50"
            >
              <ChevronLeftIcon className="h-3.5 w-3.5" />
              <span>{STATUS_LABEL[prev]}</span>
            </button>
          )}
          {next && (
            <button
              onClick={() => move(next, false)}
              disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-orange-600 py-2 text-xs font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
            >
              <span>{busy ? "Wait…" : `Mark ${STATUS_LABEL[next]}`}</span>
              {!busy && <ChevronRightIcon className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
