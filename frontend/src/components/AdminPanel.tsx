"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/client";
import AdminSettings from "@/components/AdminSettings";
import BillsList from "@/components/BillsList";
import BillSummaryCards from "@/components/BillSummaryCards";
import VegMark from "@/components/VegMark";
import {
  AlertTriangleIcon,
  DownloadIcon,
  ExternalLinkIcon,
  HistoryReceiptIcon,
  MenuBookIcon,
  QrCodeIcon,
  SearchIcon,
  SlidersIcon,
  StarIcon,
  TableGridIcon,
  TrendingUpIcon,
} from "./Icons";

const MENU_PATH = "/menu";

type Restaurant = { id: string; name: string; slug: string; table_count: number };
type Item = { id: string; name: string; qty: number; price: number };
type Order = {
  id: string;
  table_number: string;
  items: Item[];
  total: number;
  status: string;
  created_at: string;
  session_id: string | null;
  round_no: number | null;
};
type Session = {
  id: string;
  table_number: string;
  otp: string;
  status: string;
  current_round: number;
  opened_at: string | null;
};
type Product = {
  id: string;
  name: string;
  price: number;
  is_available: boolean;
  is_veg: boolean;
  category_id: string | null;
};
type Category = { id: string; name: string; emoji: string | null; position: number };
type Feedback = {
  id: string;
  order_id: string;
  table_number: string | null;
  round_no: number | null;
  rating: number;
  comment: string | null;
  created_at: string;
};

type Bucket = { qty: number; revenue: number };
type Analytics = {
  sales_today: number;
  sales_week: number;
  sales_month: number;
  total_sales: number;
  total_discount: number;
  total_gst: number;
  total_final: number;
  bill_count: number;
  round_count: number;
  top_items: { name: string; qty: number; revenue: number }[];
  peak: { h: number; count: number }[];
  diet: { veg: Bucket; non: Bucket; unknown: Bucket };
  by_category: { name: string; qty: number; revenue: number }[];
  cancelled_count: number;
  cancelled_value: number;
  cancelled: { id: string; table_number: string; items: Item[]; total: number; created_at: string }[];
};

const RANGES = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "year", label: "This Year" },
] as const;
type Range = (typeof RANGES)[number]["key"];

function rangeStartMs(r: Range) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (r === "week") {
    const day = d.getDay();
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  } else if (r === "month") d.setDate(1);
  else if (r === "year") d.setMonth(0, 1);
  return d.getTime();
}
const startIso = (r: Range) => new Date(rangeStartMs(r)).toISOString();

const fmt = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";
const num = (v: unknown) => Number(v ?? 0);
const rupee = (n: number) => `₹${Number(n).toFixed(2)}`;
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

const ORDER_COLS = "id, table_number, items, total, status, created_at, session_id, round_no";

function Pills<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (k: T) => void;
}) {
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={`shrink-0 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
            value === o.key
              ? "border-neutral-900 bg-neutral-900 text-white"
              : "border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300 hover:text-neutral-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const TABS = [
  { key: "analytics", label: "Analytics", icon: TrendingUpIcon },
  { key: "tables", label: "Tables & QR", icon: TableGridIcon },
  { key: "feedback", label: "Feedback", icon: StarIcon },
  { key: "menu", label: "Quick Menu", icon: MenuBookIcon },
  { key: "bills", label: "Bills", icon: HistoryReceiptIcon },
  { key: "settings", label: "Settings", icon: SlidersIcon },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function AdminPanel({
  restaurant: initial,
  email = "",
}: {
  restaurant: Restaurant;
  email?: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const rid = initial.id;

  const [tab, setTab] = useState<Tab>("analytics");
  const [restaurant, setRestaurant] = useState(initial);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [fbOrders, setFbOrders] = useState<Order[]>([]);
  const [an, setAn] = useState<Analytics | null>(null);
  const [aRange, setARange] = useState<Range>("today");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setOrigin(window.location.origin), 0);
    return () => clearTimeout(t);
  }, []);

  const load = useCallback(async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    const since = startIso("year");

    const sRes = await supabase
      .from("table_sessions")
      .select("id, table_number, otp, status, current_round, opened_at")
      .eq("restaurant_id", rid)
      .neq("status", "closed");
    const sessList = (sRes.data ?? []) as Session[];
    const ids = sessList.map((s) => s.id);

    const [o, a, p, c, f] = await Promise.all([
      ids.length
        ? supabase.from("orders").select(ORDER_COLS).eq("restaurant_id", rid).in("session_id", ids)
        : Promise.resolve({ data: [] as Order[], error: null }),
      supabase.rpc("admin_analytics", {
        p_restaurant_id: rid,
        p_since: startIso(aRange),
        p_today: startIso("today"),
        p_week: startIso("week"),
        p_month: startIso("month"),
        p_tz: tz,
      }),
      supabase
        .from("products")
        .select("id, name, price, is_available, is_veg, category_id")
        .eq("restaurant_id", rid)
        .order("name"),
      supabase
        .from("categories")
        .select("id, name, emoji, position")
        .eq("restaurant_id", rid)
        .order("position"),
      supabase
        .from("feedback")
        .select("id, order_id, table_number, round_no, rating, comment, created_at")
        .eq("restaurant_id", rid)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1000),
    ]);

    const fbList = (f.data ?? []) as Feedback[];
    const fbIds = fbList.slice(0, 100).map((x) => x.order_id);
    const fo = fbIds.length
      ? await supabase.from("orders").select(ORDER_COLS).eq("restaurant_id", rid).in("id", fbIds)
      : { data: [] as Order[], error: null };

    const err = sRes.error || o.error || a.error || p.error || c.error || f.error || fo.error;
    setError(err ? err.message : "");
    setSessions(sessList);
    if (o.data) setOrders(o.data as Order[]);
    if (a.data) setAn(a.data as Analytics);
    if (p.data) setProducts(p.data as Product[]);
    if (c.data) setCats(c.data as Category[]);
    if (f.data) setFeedbacks(fbList);
    if (fo.data) setFbOrders(fo.data as Order[]);
    setLoading(false);
  }, [supabase, rid, aRange]);

  useEffect(() => {
    const initialLoad = setTimeout(load, 0);
    let t: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(t);
      t = setTimeout(load, 500);
    };
    const filter = `restaurant_id=eq.${rid}`;
    let ch = supabase.channel(`admin-${rid}-${aRange}`);
    for (const table of ["orders", "table_sessions", "products", "categories", "feedback", "bills"]) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table, filter }, refresh);
    }
    ch.subscribe();
    const poll = setInterval(load, 30000);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(initialLoad);
      clearTimeout(t);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVis);
      supabase.removeChannel(ch);
    };
  }, [load, rid, supabase, aRange]);

  const live = useMemo(() => {
    return {
      active: sessions.filter((s) => s.status === "active").length,
      otpWaiting: sessions.filter((s) => s.status === "pending").length,
      pending: orders.filter((o) => o.status === "pending").length,
      preparing: orders.filter((o) => o.status === "preparing").length,
    };
  }, [sessions, orders]);

  const sales = {
    today: num(an?.sales_today),
    week: num(an?.sales_week),
    month: num(an?.sales_month),
  };

  const stats = useMemo(() => {
    const totalSales = num(an?.total_sales);
    const billCount = num(an?.bill_count);
    return {
      totalSales,
      avgOrder: billCount ? totalSales / billCount : 0,
      avgRounds: billCount ? num(an?.round_count) / billCount : 0,
      sessionCount: billCount,
      topItems: an?.top_items ?? [],
      peak: an?.peak ?? [],
      cancelled: an?.cancelled ?? [],
      cancelledCount: num(an?.cancelled_count),
      cancelledValue: num(an?.cancelled_value),
      diet: an?.diet ?? {
        veg: { qty: 0, revenue: 0 },
        non: { qty: 0, revenue: 0 },
        unknown: { qty: 0, revenue: 0 },
      },
      byCategory: an?.by_category ?? [],
    };
  }, [an]);

  const [eRange, setERange] = useState<Range>("month");
  const [exporting, setExporting] = useState(false);

  async function exportCsv() {
    setExporting(true);
    const data: Order[] = [];
    const sinceIso = startIso(eRange);
    for (let from = 0; ; from += 1000) {
      const { data: page, error: e } = await supabase
        .from("orders")
        .select(ORDER_COLS)
        .eq("restaurant_id", rid)
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .range(from, from + 999);
      if (e) {
        setError(e.message);
        setExporting(false);
        return;
      }
      data.push(...((page ?? []) as Order[]));
      if (!page || page.length < 1000) break;
    }

    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [["Date", "Time", "Table", "Round", "Status", "Items", "Total"].join(",")];
    data
      .filter((o) => o.status !== "verification_pending")
      .forEach((o) => {
        const d = new Date(o.created_at);
        const items = (o.items ?? []).map((i) => `${i.name} x${i.qty}`).join("; ");
        lines.push(
          [
            esc(d.toLocaleDateString("en-IN")),
            esc(d.toLocaleTimeString("en-IN")),
            esc(o.table_number),
            esc(o.round_no ?? ""),
            esc(o.status),
            esc(items),
            esc(o.total),
          ].join(",")
        );
      });
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `orders-${eRange}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    setExporting(false);
  }

  const tableNumbers = useMemo(() => {
    const set = new Set<number>();
    for (let i = 1; i <= restaurant.table_count; i++) set.add(i);
    sessions.forEach((s) => set.add(Number(s.table_number)));
    return Array.from(set).sort((a, b) => a - b);
  }, [restaurant.table_count, sessions]);

  async function closeSession(s: Session) {
    const notServed = orders.filter(
      (o) => o.session_id === s.id && (o.status === "pending" || o.status === "preparing")
    ).length;
    const warn = "\n\nDhyan do: ye bina bill ke table band karta hai, to is table ki sale count nahi hogi.";
    const m = notServed
      ? `Table ${s.table_number} pe ${notServed} round abhi served nahi hue. Phir bhi band karna hai?${warn}`
      : `Table ${s.table_number} band karna hai?${warn}`;
    if (!window.confirm(m)) return;
    const { error: e } = await supabase.rpc("close_table", { p_session_id: s.id });
    if (e) alert(e.message);
    else load();
  }

  const menuLink = (n?: number) =>
    `${origin}${MENU_PATH}/${restaurant.slug}${n ? `?table=${n}` : ""}`;

  async function downloadQR(n: number) {
    const url = await QRCode.toDataURL(menuLink(n), { width: 600, margin: 2 });
    const a = document.createElement("a");
    a.href = url;
    a.download = `table-${n}-qr.png`;
    a.click();
  }
  async function downloadAllQR() {
    for (let n = 1; n <= restaurant.table_count; n++) {
      await downloadQR(n);
      await new Promise((r) => setTimeout(r, 300));
    }
  }

  const [search, setSearch] = useState("");
  async function toggleProduct(p: Product) {
    setProducts((prev) =>
      prev.map((x) => (x.id === p.id ? { ...x, is_available: !x.is_available } : x))
    );
    const { error: e } = await supabase
      .from("products")
      .update({ is_available: !p.is_available })
      .eq("id", p.id)
      .eq("restaurant_id", rid);
    if (e) {
      alert(e.message);
      load();
    }
  }

  const groupedProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const match = (p: Product) => !q || p.name.toLowerCase().includes(q);
    const groups = cats
      .map((c) => ({
        key: c.id,
        title: `${c.emoji ?? ""} ${c.name}`.trim(),
        items: products.filter((p) => p.category_id === c.id && match(p)),
      }))
      .filter((g) => g.items.length > 0);
    const known = new Set(cats.map((c) => c.id));
    const other = products.filter((p) => (!p.category_id || !known.has(p.category_id)) && match(p));
    if (other.length) groups.push({ key: "other", title: "Other", items: other });
    return groups;
  }, [cats, products, search]);

  const [fRange, setFRange] = useState<Range>("month");
  const [fLowOnly, setFLowOnly] = useState(false);

  const orderById = useMemo(() => new Map(fbOrders.map((o) => [o.id, o])), [fbOrders]);

  const fb = useMemo(() => {
    const list = feedbacks.filter((f) => new Date(f.created_at).getTime() >= rangeStartMs(fRange));
    const count = list.length;
    const avg = count ? list.reduce((s, f) => s + f.rating, 0) / count : 0;
    const dist = [5, 4, 3, 2, 1].map((star) => ({ star, n: list.filter((f) => f.rating === star).length }));
    const filtered = fLowOnly ? list.filter((f) => f.rating <= 2) : list;
    return { count, avg, dist, shown: filtered.slice(0, 100) };
  }, [feedbacks, fRange, fLowOnly]);

  return (
    <div className="space-y-5">
      {/* Header + Segmented Tabs */}
      <div className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
            {restaurant.name}
          </p>
          <div className="mt-0.5 flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-neutral-900 sm:text-2xl">
              Admin Console
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> Live
            </span>
          </div>
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-neutral-900 bg-neutral-900 text-white"
                    : "border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300 hover:text-neutral-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && <div className="h-48 animate-pulse rounded-xl bg-white" />}

      {/* ===== ANALYTICS ===== */}
      {!loading && tab === "analytics" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 divide-x divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white md:grid-cols-4 md:divide-y-0">
            <div className="p-4">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Live tables
              </span>
              <p className="tabular-nums mt-1 text-2xl font-bold">{live.active}</p>
            </div>
            <div className="p-4">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> OTP baaki
              </span>
              <p className="tabular-nums mt-1 text-2xl font-bold">{live.otpWaiting}</p>
            </div>
            <div className="p-4">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <span className="h-2 w-2 rounded-full bg-orange-500" /> Pending orders
              </span>
              <p className="tabular-nums mt-1 text-2xl font-bold">{live.pending}</p>
            </div>
            <div className="p-4">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                <span className="h-2 w-2 rounded-full bg-sky-500" /> Preparing
              </span>
              <p className="tabular-nums mt-1 text-2xl font-bold">{live.preparing}</p>
            </div>
          </div>

          <div>
            <div className="grid grid-cols-3 divide-x divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
              <div className="p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Aaj ki sale
                </p>
                <p className="tabular-nums mt-1 text-base font-bold text-neutral-900 sm:text-xl">
                  {rupee(sales.today)}
                </p>
              </div>
              <div className="p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Is hafte
                </p>
                <p className="tabular-nums mt-1 text-base font-bold text-neutral-900 sm:text-xl">
                  {rupee(sales.week)}
                </p>
              </div>
              <div className="p-3.5 sm:p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Is mahine
                </p>
                <p className="tabular-nums mt-1 text-base font-bold text-orange-600 sm:text-xl">
                  {rupee(sales.month)}
                </p>
              </div>
            </div>
            <p className="mt-1.5 text-xs text-neutral-500">
              Sale = bill bane tables ki (discount ke baad, GST ke bina).
            </p>
          </div>

          <Pills options={RANGES} value={aRange} onChange={setARange} />

          <BillSummaryCards restaurantId={rid} range={aRange} />

          <div className="grid grid-cols-2 divide-x divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white md:grid-cols-4 md:divide-y-0">
            <div className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Total sale (GST ke bina)
              </p>
              <p className="tabular-nums mt-1 text-xl font-bold">{rupee(stats.totalSales)}</p>
            </div>
            <div className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Avg bill value
              </p>
              <p className="tabular-nums mt-1 text-xl font-bold">{rupee(stats.avgOrder)}</p>
            </div>
            <div className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Avg rounds / table
              </p>
              <p className="tabular-nums mt-1 text-xl font-bold">{stats.avgRounds.toFixed(1)}</p>
            </div>
            <div className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Table sessions
              </p>
              <p className="tabular-nums mt-1 text-xl font-bold">{stats.sessionCount}</p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-600">
                Top selling items
              </h2>
              {stats.topItems.length === 0 && (
                <p className="text-sm text-neutral-500">Abhi data nahi hai.</p>
              )}
              <ul className="divide-y divide-neutral-100 text-sm">
                {stats.topItems.map((it, i) => (
                  <li key={it.name} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <span className="truncate font-medium text-neutral-900">
                      <span className="mr-2 font-mono text-xs font-bold text-orange-600">
                        {i + 1}.
                      </span>
                      {it.name}
                    </span>
                    <span className="tabular-nums whitespace-nowrap text-xs font-semibold text-neutral-500">
                      {it.qty} sold • {rupee(it.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-600">
                Peak hours
              </h2>
              {stats.peak.length === 0 && (
                <p className="text-sm text-neutral-500">Abhi data nahi hai.</p>
              )}
              <ul className="space-y-2.5 text-sm">
                {stats.peak.map((p) => (
                  <li key={p.h} className="flex items-center gap-2.5">
                    <span className="tabular-nums w-14 shrink-0 text-xs font-medium text-neutral-600">
                      {hourLabel(p.h)}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className="h-full rounded-full bg-orange-600"
                        style={{ width: `${(p.count / stats.peak[0].count) * 100}%` }}
                      />
                    </div>
                    <span className="tabular-nums w-8 text-right text-xs font-bold text-neutral-900">
                      {p.count}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-600">
                Veg vs Non-veg
              </h2>
              {(() => {
                const { veg, non, unknown } = stats.diet;
                const all = num(veg.revenue) + num(non.revenue) + num(unknown.revenue);
                if (all === 0) return <p className="text-sm text-neutral-500">Abhi data nahi hai.</p>;
                const rows = [
                  { label: "Veg", color: "bg-emerald-600", ...veg },
                  { label: "Non-veg", color: "bg-rose-600", ...non },
                  ...(num(unknown.qty)
                    ? [{ label: "Deleted items", color: "bg-neutral-400", ...unknown }]
                    : []),
                ];
                return (
                  <ul className="space-y-3 text-sm">
                    {rows.map((r) => (
                      <li key={r.label}>
                        <div className="mb-1 flex justify-between gap-2 text-xs">
                          <span className="font-semibold text-neutral-900">{r.label}</span>
                          <span className="tabular-nums text-neutral-500">
                            {num(r.qty)} items • {rupee(num(r.revenue))} (
                            {((num(r.revenue) / all) * 100).toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                          <div
                            className={`h-full rounded-full ${r.color}`}
                            style={{ width: `${(num(r.revenue) / all) * 100}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                );
              })()}
              <p className="mt-3 text-xs text-neutral-400">
                Items ka sale, discount aur GST se pehle.
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-600">
                Category-wise sale
              </h2>
              {stats.byCategory.length === 0 && (
                <p className="text-sm text-neutral-500">Abhi data nahi hai.</p>
              )}
              <ul className="space-y-3 text-sm">
                {stats.byCategory.map((c) => (
                  <li key={c.name}>
                    <div className="mb-1 flex justify-between gap-2 text-xs">
                      <span className="font-semibold text-neutral-900">{c.name}</span>
                      <span className="tabular-nums whitespace-nowrap text-neutral-500">
                        {c.qty} sold • {rupee(c.revenue)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className="h-full rounded-full bg-orange-600"
                        style={{ width: `${(num(c.revenue) / num(stats.byCategory[0].revenue)) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-neutral-400">
                Items ka sale, discount aur GST se pehle.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-600">
              Cancelled orders
            </h2>
            <p className="mt-1 mb-3 text-xs text-neutral-500">
              {stats.cancelledCount} orders • {rupee(stats.cancelledValue)} ki value
              {stats.cancelledCount > stats.cancelled.length &&
                ` (latest ${stats.cancelled.length} neeche)`}
            </p>
            {stats.cancelled.length === 0 && (
              <p className="text-sm text-neutral-500">Koi cancelled order nahi.</p>
            )}
            <ul className="space-y-2 text-sm">
              {stats.cancelled.map((o) => (
                <li key={o.id} className="rounded-lg border border-rose-200 bg-rose-50/70 p-3">
                  <div className="flex justify-between font-semibold text-neutral-900">
                    <span>
                      Table {o.table_number} • {fmt(o.created_at)}
                    </span>
                    <span className="tabular-nums">{rupee(Number(o.total))}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-neutral-600">
                    {(o.items ?? []).map((i) => `${i.name} × ${i.qty}`).join(", ")}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-600">
              Export (CSV / Excel)
            </h2>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Pills options={RANGES} value={eRange} onChange={setERange} />
              <button
                onClick={exportCsv}
                disabled={exporting}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-neutral-900 px-4 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                <DownloadIcon className="h-4 w-4" />
                <span>{exporting ? "Preparing..." : "Download CSV"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== TABLES ===== */}
      {!loading && tab === "tables" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              {sessions.length} chalu / {tableNumbers.length} tables
            </p>
            <button
              onClick={downloadAllQR}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 text-xs font-semibold text-white hover:bg-neutral-800"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>Download all QR</span>
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tableNumbers.map((n) => {
              const s = sessions.find((x) => String(x.table_number) === String(n));
              const mine = s ? orders.filter((o) => o.session_id === s.id) : [];
              const active = mine.filter(
                (o) => o.status === "pending" || o.status === "preparing"
              ).length;
              const confirmedRounds = new Set(
                mine
                  .filter((o) => o.status !== "verification_pending" && o.status !== "cancelled")
                  .map((o) => o.round_no)
              ).size;

              let cls = "border-neutral-200 bg-white";
              let badge = "bg-neutral-100 text-neutral-600";
              let label = "Free";
              if (s?.status === "pending") {
                cls = "border-amber-300 bg-amber-50/70";
                badge = "bg-amber-100 text-amber-900";
                label = "OTP baaki";
              } else if (s?.status === "active") {
                cls = "border-emerald-300 bg-emerald-50/50";
                badge = "bg-emerald-100 text-emerald-900";
                label = `Active · R${s.current_round}`;
              }

              return (
                <div key={n} className={`rounded-xl border p-4 ${cls}`}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-neutral-900">Table {n}</h3>
                    <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge}`}>
                      {label}
                    </span>
                  </div>
                  {s && (
                    <div className="mt-2.5 space-y-0.5 text-xs text-neutral-600">
                      <div>
                        OTP: <b className="font-mono text-sm tracking-widest text-neutral-900">{s.otp}</b>
                      </div>
                      <div>Rounds: {confirmedRounds} · Open: {active}</div>
                      <div className="text-[11px] text-neutral-400">Opened: {fmt(s.opened_at)}</div>
                    </div>
                  )}
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <button
                      onClick={() => downloadQR(n)}
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                    >
                      <QrCodeIcon className="h-3.5 w-3.5" />
                      <span>QR</span>
                    </button>
                    <a
                      href={menuLink(n)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                    >
                      <ExternalLinkIcon className="h-3.5 w-3.5" />
                      <span>Preview</span>
                    </a>
                    {s && (
                      <button
                        onClick={() => closeSession(s)}
                        className="ml-auto rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Close table
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== FEEDBACK ===== */}
      {!loading && tab === "feedback" && (
        <div className="space-y-4">
          <Pills options={RANGES} value={fRange} onChange={setFRange} />

          <div className="grid grid-cols-2 divide-x divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
            <div className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Average rating
              </p>
              <p className="tabular-nums mt-1 text-2xl font-bold">
                {fb.count ? `${fb.avg.toFixed(1)} ★` : "-"}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Total feedback
              </p>
              <p className="tabular-nums mt-1 text-2xl font-bold">{fb.count}</p>
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-600">
              Rating breakdown
            </h2>
            <ul className="space-y-2 text-sm">
              {fb.dist.map((d) => (
                <li key={d.star} className="flex items-center gap-2.5">
                  <span className="inline-flex w-10 shrink-0 items-center gap-1 text-xs font-semibold text-neutral-700">
                    {d.star} <StarIcon filled className="h-3.5 w-3.5 text-orange-500" />
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
                    <div
                      className="h-full rounded-full bg-orange-600"
                      style={{ width: fb.count ? `${(d.n / fb.count) * 100}%` : "0%" }}
                    />
                  </div>
                  <span className="tabular-nums w-8 text-right text-xs font-bold text-neutral-700">
                    {d.n}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-600">
              Customer feedback
            </h2>
            <button
              onClick={() => setFLowOnly((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                fLowOnly
                  ? "border-rose-600 bg-rose-600 text-white"
                  : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              Low rating (1-2 ★)
            </button>
          </div>

          {fb.shown.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
              Abhi koi feedback nahi hai.
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
              {fb.shown.map((f) => {
                const ord = orderById.get(f.order_id);
                return (
                  <div key={f.id} className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <StarIcon
                            key={star}
                            filled={star <= f.rating}
                            className={`h-4 w-4 ${
                              star <= f.rating ? "text-orange-500" : "text-neutral-200"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs text-neutral-400">{fmt(f.created_at)}</span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-500">
                      Table {f.table_number ?? "-"}
                      {f.round_no ? ` · Round ${f.round_no}` : ""}
                    </p>
                    {f.comment && (
                      <p className="mt-1 text-sm font-medium text-neutral-900">“{f.comment}”</p>
                    )}
                    {ord && (
                      <p className="mt-1.5 text-xs text-neutral-500">
                        {(ord.items ?? []).map((i) => `${i.name} × ${i.qty}`).join(", ")}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===== QUICK MENU ===== */}
      {!loading && tab === "menu" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              {products.filter((p) => p.is_available).length} available / {products.length} items
            </p>
            <div className="relative w-full sm:w-64">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item..."
                className="h-9 w-full rounded-lg border border-neutral-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-neutral-400"
              />
            </div>
          </div>

          {groupedProducts.map((g) => (
            <section key={g.key} className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                {g.title}
              </h2>
              <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
                {g.items.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <VegMark veg={p.is_veg} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-neutral-900">{p.name}</p>
                        <p className="tabular-nums text-xs text-neutral-500">
                          {rupee(Number(p.price))}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleProduct(p)}
                      className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        p.is_available
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "border-neutral-200 bg-neutral-100 text-neutral-500 hover:bg-neutral-200"
                      }`}
                    >
                      {p.is_available ? "Available" : "Sold out"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
          {groupedProducts.length === 0 && (
            <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
              Koi item nahi mila.
            </div>
          )}
        </div>
      )}

      {/* ===== BILLS ===== */}
      {tab === "bills" && <BillsList restaurantId={rid} />}

      {/* ===== SETTINGS ===== */}
      {!loading && tab === "settings" && (
        <AdminSettings
          key={`${restaurant.name}-${restaurant.table_count}`}
          restaurant={restaurant}
          email={email}
          origin={origin}
          categoryCount={cats.length}
          productCount={products.length}
          availableCount={products.filter((p) => p.is_available).length}
          onRestaurantUpdated={(next) => setRestaurant((r) => ({ ...r, ...next }))}
          onOpenTablesTab={() => setTab("tables")}
        />
      )}
    </div>
  );
}
