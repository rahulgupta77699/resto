"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import BillSummaryCards from "@/components/BillSummaryCards";
import { AlertTriangleIcon, ChevronRightIcon, HistoryReceiptIcon } from "./Icons";

type Item = { id: string; name: string; qty: number; price: number };
type BillRound = { round_no: number | null; items: Item[]; total: number };
type Bill = {
  id: string;
  session_id: string;
  bill_no: number;
  table_number: string;
  rounds: BillRound[];
  subtotal: number;
  discount_amount: number;
  gst_applied: boolean;
  gst_percent: number;
  gst_amount: number;
  total: number;
  created_at: string;
};
type SessionTimes = { opened_at: string | null; closed_at: string | null };
type Summary = { total_sales: number; bill_count: number; total_final: number };

const TABS = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "year", label: "This Year" },
] as const;
type Range = (typeof TABS)[number]["key"];

function rangeStart(r: Range) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (r === "week") {
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  } else if (r === "month") {
    d.setDate(1);
  } else if (r === "year") {
    d.setMonth(0, 1);
  }
  return d.toISOString();
}

const fmt = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";
const money = (n: unknown) => `₹${Number(n ?? 0).toFixed(2)}`;

const PAGE = 20;
const BILL_COLS =
  "id, session_id, bill_no, table_number, rounds, subtotal, discount_amount, gst_applied, gst_percent, gst_amount, total, created_at";

export default function OrderHistory({
  restaurantId,
  restaurantName,
}: {
  restaurantId: string;
  restaurantName?: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [range, setRange] = useState<Range>("today");
  const [bills, setBills] = useState<Bill[]>([]);
  const [times, setTimes] = useState<Record<string, SessionTimes>>({});
  const [summary, setSummary] = useState<Summary | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const loadedRef = useRef(0);
  const timesRef = useRef<Record<string, SessionTimes>>({});

  const fetchTimes = useCallback(
    async (list: Bill[]) => {
      const missing = [...new Set(list.map((b) => b.session_id))].filter(
        (id) => id && !timesRef.current[id]
      );
      if (!missing.length) return;
      const next = { ...timesRef.current };
      for (let i = 0; i < missing.length; i += 100) {
        const { data } = await supabase
          .from("table_sessions")
          .select("id, opened_at, closed_at")
          .eq("restaurant_id", restaurantId)
          .in("id", missing.slice(i, i + 100));
        (data ?? []).forEach((s: { id: string; opened_at: string | null; closed_at: string | null }) => {
          next[s.id] = { opened_at: s.opened_at, closed_at: s.closed_at };
        });
      }
      timesRef.current = next;
      setTimes(next);
    },
    [supabase, restaurantId]
  );

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const since = rangeStart(range);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    loadedRef.current = 0;

    async function load(showLoading: boolean) {
      if (showLoading) setLoading(true);
      setError("");
      const count = Math.max(loadedRef.current, PAGE);

      const [b, s] = await Promise.all([
        supabase
          .from("bills")
          .select(BILL_COLS)
          .eq("restaurant_id", restaurantId)
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .range(0, count - 1),
        supabase.rpc("admin_analytics", {
          p_restaurant_id: restaurantId,
          p_since: since,
          p_today: rangeStart("today"),
          p_week: rangeStart("week"),
          p_month: rangeStart("month"),
          p_tz: tz,
        }),
      ]);
      if (stop) return;

      const err = b.error || s.error;
      if (err) {
        setError(err.message);
        setLoading(false);
        return;
      }
      const list = (b.data ?? []) as Bill[];
      loadedRef.current = list.length;
      setBills(list);
      setHasMore(list.length === count);
      setSummary(s.data as Summary);
      await fetchTimes(list);
      if (stop) return;
      setLoading(false);
    }

    const initial = setTimeout(() => load(true), 0);

    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => load(false), 500);
    };
    const filter = `restaurant_id=eq.${restaurantId}`;
    const ch = supabase
      .channel(`history-${restaurantId}-${range}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bills", filter }, refresh)
      .subscribe();

    return () => {
      stop = true;
      clearTimeout(initial);
      clearTimeout(timer);
      supabase.removeChannel(ch);
    };
  }, [range, restaurantId, supabase, fetchTimes]);

  async function loadMore() {
    setLoadingMore(true);
    const { data, error: e } = await supabase
      .from("bills")
      .select(BILL_COLS)
      .eq("restaurant_id", restaurantId)
      .gte("created_at", rangeStart(range))
      .order("created_at", { ascending: false })
      .range(bills.length, bills.length + PAGE - 1);
    if (e) {
      setError(e.message);
      setLoadingMore(false);
      return;
    }
    const more = (data ?? []) as Bill[];
    const seen = new Set(bills.map((b) => b.id));
    const merged = [...bills, ...more.filter((m) => !seen.has(m.id))];
    loadedRef.current = merged.length;
    setBills(merged);
    setHasMore(more.length === PAGE);
    await fetchTimes(more);
    setLoadingMore(false);
  }

  const toggle = (id: string) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {restaurantName && (
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
              {restaurantName}
            </p>
          )}
          <div className="mt-0.5 flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-neutral-900 sm:text-2xl">
              Order History
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> Live
            </span>
          </div>
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setRange(t.key)}
              className={`shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                range === t.key
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <BillSummaryCards restaurantId={restaurantId} range={range} />

      {!loading && !error && (
        <div className="grid grid-cols-2 divide-x divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <div className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Table Sessions (bills)
            </p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-neutral-900">
              {Number(summary?.bill_count ?? 0)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Total Sale (GST ke bina)
            </p>
            <p className="tabular-nums mt-1 text-2xl font-bold text-orange-600">
              {money(summary?.total_sales)}
            </p>
          </div>
        </div>
      )}

      {loading && <div className="h-44 animate-pulse rounded-xl bg-white" />}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && bills.length === 0 && (
        <div className="rounded-xl border border-neutral-200 bg-white px-6 py-12 text-center">
          <HistoryReceiptIcon className="mx-auto mb-2.5 h-7 w-7 text-neutral-300" />
          <p className="text-sm font-medium text-neutral-600">Is period me koi bill nahi bana.</p>
        </div>
      )}

      {!loading && !error && bills.length > 0 && (
        <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
          {bills.map((b) => {
            const t = times[b.session_id];
            const rounds = [...(b.rounds ?? [])].sort(
              (x, y) => (x.round_no ?? 99) - (y.round_no ?? 99)
            );
            const isOpen = !!expanded[b.id];

            return (
              <div key={b.id}>
                <button
                  type="button"
                  onClick={() => toggle(b.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-neutral-50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-neutral-900 px-2 py-0.5 text-xs font-bold text-white">
                        Table {b.table_number}
                      </span>
                      <span className="text-sm font-bold text-neutral-900">Bill #{b.bill_no}</span>
                      <span className="text-xs font-medium text-neutral-400">
                        {rounds.length} round{rounds.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-neutral-500">
                      {t
                        ? `Opened: ${fmt(t.opened_at)} • Closed: ${fmt(t.closed_at)}`
                        : fmt(b.created_at)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="tabular-nums text-base font-bold text-orange-600">
                      {money(b.total)}
                    </span>
                    <ChevronRightIcon
                      className={`h-4 w-4 text-neutral-400 transition-transform ${
                        isOpen ? "rotate-90 text-neutral-900" : ""
                      }`}
                    />
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-neutral-100 bg-neutral-50/70 px-4 py-4">
                    <div className="grid gap-3 md:grid-cols-2">
                      {rounds.map((r, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-neutral-200 bg-white p-3"
                        >
                          <div className="mb-2 flex items-center justify-between border-b border-neutral-100 pb-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500">
                            <span>{r.round_no == null ? "Order" : `Round ${r.round_no}`}</span>
                            <span className="tabular-nums text-neutral-900">{money(r.total)}</span>
                          </div>
                          <ul className="space-y-1 text-xs text-neutral-700">
                            {(r.items ?? []).map((it, i) => (
                              <li key={i} className="flex justify-between gap-2">
                                <span>
                                  {it.name} × {it.qty}
                                </span>
                                <span className="tabular-nums font-medium">
                                  {money(it.price * it.qty)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3.5 py-2.5 text-xs">
                      <span className="tabular-nums text-neutral-500">
                        Items {money(b.subtotal)}
                        {Number(b.discount_amount) > 0
                          ? ` · Discount −${money(b.discount_amount)}`
                          : ""}
                        {b.gst_applied
                          ? ` · GST (${Number(b.gst_percent)}%) +${money(b.gst_amount)}`
                          : ""}
                      </span>
                      <span className="tabular-nums font-bold text-neutral-900">
                        Final: {money(b.total)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {hasMore && !loading && (
        <div className="text-center">
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-lg border border-neutral-200 bg-white px-5 py-2 text-xs font-semibold text-neutral-900 hover:bg-neutral-50 disabled:opacity-50"
          >
            {loadingMore ? "Load ho raha hai..." : "Aur dikhao"}
          </button>
        </div>
      )}
    </div>
  );
}
