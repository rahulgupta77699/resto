"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AlertTriangleIcon } from "./Icons";

export type SummaryRange = "today" | "week" | "month" | "year";

type Summary = {
  bill_count: number;
  normal_total: number;
  total_sales: number;
  total_discount: number;
  with_gst_only: number;
  total_final: number;
  total_gst: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const rupee = (n: number) => `₹${n.toFixed(2)}`;

function startIso(r: SummaryRange) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (r === "week") {
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  } else if (r === "month") d.setDate(1);
  else if (r === "year") d.setMonth(0, 1);
  return d.toISOString();
}

export default function BillSummaryCards({
  restaurantId,
  range,
}: {
  restaurantId: string;
  range: SummaryRange;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [s, setS] = useState<Summary | null>(null);
  const [loadedRange, setLoadedRange] = useState<SummaryRange | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    const { data, error: e } = await supabase.rpc("admin_analytics", {
      p_restaurant_id: restaurantId,
      p_since: startIso(range),
      p_today: startIso("today"),
      p_week: startIso("week"),
      p_month: startIso("month"),
      p_tz: tz,
    });
    if (e) {
      setError(e.message);
      setLoadedRange(range);
      return;
    }
    setError("");
    setS(data as Summary);
    setLoadedRange(range);
  }, [supabase, restaurantId, range]);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const initial = setTimeout(load, 0);
    const refresh = () => {
      clearTimeout(t);
      t = setTimeout(load, 500);
    };
    const ch = supabase
      .channel(`bill-cards-${restaurantId}-${range}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bills", filter: `restaurant_id=eq.${restaurantId}` },
        refresh
      )
      .subscribe();
    const poll = setInterval(load, 30000);
    return () => {
      clearTimeout(initial);
      clearTimeout(t);
      clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, [load, supabase, restaurantId, range]);

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        <AlertTriangleIcon className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const n = (v: unknown) => r2(Number(v ?? 0));
  const count = Number(s?.bill_count ?? 0);
  const loading = loadedRange !== range;

  const metrics = [
    { value: rupee(n(s?.normal_total)), label: "Normal", hint: "Items ka total", accent: false },
    {
      value: rupee(n(s?.total_sales)),
      label: "With discount",
      hint: `Discount ${rupee(n(s?.total_discount))}`,
      accent: false,
    },
    { value: rupee(n(s?.with_gst_only)), label: "With GST", hint: "Discount ke bina", accent: false },
    {
      value: rupee(n(s?.total_final)),
      label: "With both",
      hint: `GST ${rupee(n(s?.total_gst))} · gallay me aaya`,
      accent: true,
    },
  ];

  return (
    <div className={`transition-opacity ${loading ? "opacity-60" : ""}`}>
      <div className="grid grid-cols-2 divide-x divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white md:grid-cols-4 md:divide-y-0">
        {metrics.map((m) => (
          <div key={m.label} className={`p-4 ${m.accent ? "bg-orange-50/50" : ""}`}>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              {m.label}
            </p>
            <p
              className={`tabular-nums mt-1 text-lg font-bold sm:text-xl ${
                m.accent ? "text-orange-600" : "text-neutral-900"
              }`}
            >
              {m.value}
            </p>
            <p className="mt-0.5 text-[11px] text-neutral-400">{m.hint}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        {count} bill{count === 1 ? "" : "s"}. Ye 4 numbers sirf un orders ke hain jinka bill bana hai.
      </p>
    </div>
  );
}
