"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Category, Product, Restaurant } from "@/lib/types";
import ProductImage from "@/components/ProductImage";
import VegMark from "@/components/VegMark";
import { LineItem, OrderStatus, STATUS_LABEL, STATUS_STYLE } from "@/lib/tableTypes";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClockIcon,
  LockIcon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
  ShoppingBagIcon,
  StarIcon,
  XIcon,
} from "./Icons";

type OrderState = "idle" | "sending" | "otp" | "verifying" | "confirmed" | "failed";
type Sess = { sessionId: string; otp: string; table: string };
type Round = { id: string; round_no: number; status: OrderStatus; items: LineItem[]; total: number };
type RpcResult = {
  result: string;
  order_id?: string;
  session_id?: string;
  table?: string;
  round_no?: number;
  attempts_left?: number;
  message?: string;
};

function Stepper({ qty, onChange }: { qty: number; onChange: (q: number) => void }) {
  return (
    <div className="inline-flex h-8 items-center overflow-hidden rounded-lg border border-orange-600 bg-orange-50/60 text-orange-700">
      <button
        type="button"
        onClick={() => onChange(qty - 1)}
        aria-label="Decrease quantity"
        className="flex h-full w-8 items-center justify-center transition hover:bg-orange-100"
      >
        <MinusIcon className="h-3.5 w-3.5" />
      </button>
      <span className="tabular-nums min-w-5 text-center text-xs font-bold text-neutral-900">
        {qty}
      </span>
      <button
        type="button"
        onClick={() => onChange(qty + 1)}
        aria-label="Increase quantity"
        className="flex h-full w-8 items-center justify-center transition hover:bg-orange-100"
      >
        <PlusIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function FeedbackForm({
  onSubmit,
}: {
  onSubmit: (rating: number, comment: string) => Promise<string | null>;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function send() {
    if (!rating) return setErr("Pehle star rating do.");
    setErr("");
    setBusy(true);
    const e = await onSubmit(rating, comment.trim());
    setBusy(false);
    if (e) setErr(e);
  }

  return (
    <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <p className="text-xs font-semibold text-neutral-900">Khana kaisa laga?</p>
      <div className="mt-1.5 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            aria-label={`${n} star`}
            className="rounded p-0.5"
          >
            <StarIcon
              filled={n <= rating}
              className={`h-6 w-6 ${n <= rating ? "text-orange-500" : "text-neutral-300"}`}
            />
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value.slice(0, 500))}
        placeholder="Kuch kehna hai? (optional)"
        rows={2}
        className="mt-2 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 outline-none focus:border-neutral-400"
      />
      {err && <p className="mt-1 text-xs font-medium text-rose-600">{err}</p>}
      <button
        onClick={send}
        disabled={busy || !rating}
        className="mt-2 h-9 w-full rounded-lg bg-orange-600 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
      >
        {busy ? "Bhej rahe hain…" : "Feedback bhejo"}
      </button>
    </div>
  );
}

function RoundProgress({ status }: { status: OrderStatus }) {
  const step = status === "pending" ? 1 : status === "preparing" ? 2 : status === "served" ? 3 : 0;
  if (step === 0) return null;
  const labels = ["Pending", "Preparing", "Served"];
  return (
    <div className="mt-2.5 grid grid-cols-3 gap-1.5">
      {labels.map((lbl, idx) => {
        const active = idx + 1 <= step;
        return (
          <div key={lbl}>
            <div className={`h-1 rounded-full ${active ? "bg-orange-600" : "bg-neutral-200"}`} />
            <p
              className={`mt-1 text-[10px] font-semibold ${
                active ? "text-orange-700" : "text-neutral-400"
              }`}
            >
              {lbl}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export default function PublicMenu({ slug }: { slug: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [prods, setProds] = useState<Product[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "notfound">("loading");
  const [query, setQuery] = useState("");
  const [diet, setDiet] = useState<"all" | "veg" | "non">("all");
  const [activeCatId, setActiveCatId] = useState<string | null>(null);

  // ---- QR table (?table=5) ----
  const [qrReady, setQrReady] = useState(false);
  const [qrTable, setQrTable] = useState<string | null>(null);

  // ---- order / cart ----
  const [cart, setCart] = useState<Record<string, number>>({});
  const [showCart, setShowCart] = useState(false);
  const [showOrders, setShowOrders] = useState(false);
  const [table, setTable] = useState("");
  const [orderState, setOrderState] = useState<OrderState>("idle");
  const [orderError, setOrderError] = useState("");

  // ---- OTP / session ----
  const [pendingOrderId, setPendingOrderId] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [roundOtp, setRoundOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [failMsg, setFailMsg] = useState("");
  const [confirmedRound, setConfirmedRound] = useState<number | null>(null);
  const [sess, setSess] = useState<Sess | null>(null);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [fbDone, setFbDone] = useState<string[]>([]);

  const restaurantId = restaurant?.id;
  const storeKey = restaurantId ? `ordersession:${restaurantId}` : "";

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const param = new URLSearchParams(window.location.search).get("table")?.trim() ?? "";
        if (/^[0-9]{1,3}$/.test(param) && parseInt(param, 10) >= 1) {
          const norm = String(parseInt(param, 10));
          setQrTable(norm);
          setTable(norm);
        }
      } catch {
        /* ignore */
      }
      setQrReady(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const load = useCallback(async () => {
    const { data: r } = await supabase
      .from("restaurants")
      .select("id, name, slug")
      .eq("slug", slug)
      .maybeSingle();
    if (!r) return setState("notfound");

    const [c, p] = await Promise.all([
      supabase.from("categories").select("*").eq("restaurant_id", r.id).order("position").order("created_at"),
      supabase.from("products").select("*").eq("restaurant_id", r.id).order("created_at", { ascending: false }),
    ]);
    setRestaurant(r);
    setCats((c.data ?? []) as Category[]);
    setProds(((p.data ?? []) as Product[]).map((x) => ({ ...x, price: Number(x.price) })));
    setState("ready");
  }, [supabase, slug]);

  useEffect(() => {
    const initial = setTimeout(load, 0);
    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(initial);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  useEffect(() => {
    if (!restaurantId) return;
    const ch = supabase.channel(`public-${restaurantId}`);

    ch.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "restaurants", filter: `id=eq.${restaurantId}` },
      () => load()
    );
    for (const t of ["categories", "products"]) {
      const filter = `restaurant_id=eq.${restaurantId}`;
      ch.on("postgres_changes", { event: "INSERT", schema: "public", table: t, filter }, () => load());
      ch.on("postgres_changes", { event: "UPDATE", schema: "public", table: t, filter }, () => load());
      ch.on("postgres_changes", { event: "DELETE", schema: "public", table: t }, () => load());
    }
    ch.subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [supabase, restaurantId, load]);

  useEffect(() => {
    if (!storeKey || !qrReady) return;
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem(storeKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Sess;
          if (parsed?.sessionId && parsed?.otp && parsed?.table) {
            if (qrTable === null || parsed.table === qrTable) {
              setSess(parsed);
              setTable(parsed.table);
            }
          }
        }
      } catch {
        /* ignore */
      }
    }, 0);
    return () => clearTimeout(t);
  }, [storeKey, qrReady, qrTable]);

  useEffect(() => {
    if (!sess || !storeKey) return;
    let stop = false;

    const poll = async () => {
      const { data, error } = await supabase.rpc("get_session_rounds", {
        p_session_id: sess.sessionId,
        p_otp: sess.otp,
      });
      if (stop || error || !data) return;
      const d = data as { session: string; rounds?: Round[] };
      if (d.session === "closed" || d.session === "invalid") {
        try {
          localStorage.removeItem(storeKey);
        } catch {
          /* ignore */
        }
        setSess(null);
        setRounds([]);
        setRoundOtp("");
        setFbDone([]);
        setShowOrders(false);
        setSessionEnded(true);
        return;
      }
      setRounds(d.rounds ?? []);

      const { data: fb } = await supabase.rpc("get_session_feedback", {
        p_session_id: sess.sessionId,
        p_otp: sess.otp,
      });
      if (!stop && Array.isArray(fb)) setFbDone(fb as string[]);
    };

    poll();
    const t = setInterval(poll, 4000);
    const onVis = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [sess, storeKey, supabase]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cats
      .map((c) => ({
        cat: c,
        products: prods.filter(
          (p) =>
            p.category_id === c.id &&
            (diet === "all" || (diet === "veg" ? p.is_veg : !p.is_veg)) &&
            (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
        ),
      }))
      .filter((x) => x.products.length > 0);
  }, [cats, prods, query, diet]);

  const cartLines = useMemo(
    () =>
      prods
        .filter((p) => (cart[p.id] ?? 0) > 0 && p.is_available)
        .map((p) => ({ id: p.id, name: p.name, price: p.price, qty: cart[p.id] })),
    [prods, cart]
  );
  const count = cartLines.reduce((s, l) => s + l.qty, 0);
  const total = cartLines.reduce((s, l) => s + l.qty * l.price, 0);

  const setQty = (id: string, q: number) =>
    setCart((prev) => {
      const next = { ...prev };
      if (q <= 0) delete next[id];
      else next[id] = Math.min(q, 20);
      return next;
    });

  function saveSession(s: Sess) {
    setSess(s);
    setTable(s.table);
    setSessionEnded(false);
    try {
      localStorage.setItem(`ordersession:${restaurantId}`, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }

  function handleResult(r: RpcResult, otpUsed: string | null, source: "submit" | "verify") {
    if (r.result === "confirmed" && r.session_id) {
      saveSession({ sessionId: r.session_id, otp: otpUsed ?? "", table: r.table ?? table.trim() });
      setCart({});
      setOtpInput("");
      setRoundOtp("");
      setConfirmedRound(r.round_no ?? null);
      setOrderState("confirmed");
      return;
    }

    if (r.order_id) setPendingOrderId(r.order_id);

    if (r.result === "otp_required") {
      setOtpError("");
      setOrderState("otp");
      return;
    }

    if (r.result === "wrong_otp") {
      if (source === "submit") {
        setRoundOtp("");
        setOrderError("Galat OTP. Waiter se sahi OTP pucho.");
        setOrderState("idle");
      } else {
        setOtpError(`Galat OTP. ${r.attempts_left ?? 0} attempt bache.`);
        setOrderState("otp");
      }
      return;
    }

    if (r.result === "too_many_attempts") {
      setFailMsg("Bahut galat attempts hue, ye request cancel ho gayi. Dobara order submit karo.");
      setOrderState("failed");
      return;
    }

    if (r.result === "expired") {
      setFailMsg(
        "Ye request expire ho gayi (waiter ne verify nahi kiya ya table band ho gaya). Dobara order submit karo."
      );
      setOrderState("failed");
      return;
    }

    setOrderError(r.message ?? "Kuch gadbad hui. Dobara try karo.");
    setOrderState("idle");
  }

  async function submitOrder() {
    const t = table.trim();
    if (!t) return setOrderError("Table number daalo.");
    if (!/^[0-9]{1,3}$/.test(t)) return setOrderError("Table number sahi daalo (sirf number, jaise 5).");
    if (!cartLines.length) return setOrderError("Pehle kuch select karo.");
    if (!restaurant) return;

    const hasSession = !!sess && String(parseInt(t, 10)) === sess.table;
    let otpToSend: string | null = null;
    if (hasSession) {
      const o = roundOtp.trim();
      if (!/^[0-9]{4}$/.test(o)) return setOrderError("Order ke liye 4 digit ka OTP daalo.");
      otpToSend = o;
    }

    setOrderError("");
    setOtpError("");
    setOrderState("sending");

    const { data, error } = await supabase.rpc("submit_order", {
      p_restaurant_id: restaurant.id,
      p_table: t,
      p_items: cartLines.map((l) => ({ id: l.id, qty: l.qty })),
      p_otp: otpToSend,
    });
    if (error || !data) {
      setOrderState("idle");
      return setOrderError("Order bhej nahi paye. Dobara try karo.");
    }
    handleResult(data as RpcResult, otpToSend, "submit");
  }

  async function verifyOtp() {
    const o = otpInput.trim();
    if (!/^[0-9]{4}$/.test(o)) return setOtpError("4 digit ka OTP daalo.");
    setOtpError("");
    setOrderState("verifying");

    const { data, error } = await supabase.rpc("verify_order_otp", {
      p_order_id: pendingOrderId,
      p_otp: o,
    });
    if (error || !data) {
      setOrderState("otp");
      return setOtpError("Verify nahi ho paya. Dobara try karo.");
    }
    handleResult(data as RpcResult, o, "verify");
  }

  async function submitFeedback(orderId: string, rating: number, comment: string): Promise<string | null> {
    if (!sess) return "Session nahi mila.";
    const { data, error } = await supabase.rpc("submit_feedback", {
      p_session_id: sess.sessionId,
      p_otp: sess.otp,
      p_order_id: orderId,
      p_rating: rating,
      p_comment: comment || null,
    });
    if (error || !data) return "Feedback bhej nahi paye. Dobara try karo.";
    const r = data as RpcResult;
    if (r.result === "ok" || r.result === "already") {
      setFbDone((p) => (p.includes(orderId) ? p : [...p, orderId]));
      return null;
    }
    return r.message ?? "Kuch gadbad hui. Dobara try karo.";
  }

  const closeCart = () => {
    setShowCart(false);
    setOrderState("idle");
    setOrderError("");
    setOtpError("");
    setOtpInput("");
    setRoundOtp("");
  };

  if (state === "loading") {
    return (
      <div className="min-h-screen bg-white">
        <div className="mx-auto max-w-xl animate-pulse space-y-5 px-4 py-5">
          <div className="h-7 w-44 rounded bg-neutral-100" />
          <div className="h-9 rounded-lg bg-neutral-100" />
          <div className="space-y-4 pt-2">
            <div className="h-20 rounded-xl bg-neutral-100" />
            <div className="h-20 rounded-xl bg-neutral-100" />
          </div>
        </div>
      </div>
    );
  }
  if (state === "notfound" || !restaurant) {
    return (
      <div className="grid min-h-screen place-items-center bg-white px-4 text-center">
        <div className="max-w-xs space-y-2">
          <h1 className="text-base font-bold text-neutral-900">Menu available nahi hai</h1>
          <p className="text-xs text-neutral-500">Please scan a valid restaurant table QR code.</p>
        </div>
      </div>
    );
  }

  const goTo = (id: string) => {
    setActiveCatId(id);
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const showForm = orderState === "idle" || orderState === "sending";
  const activeTableBadge = qrTable || sess?.table || null;
  const latestRound = rounds[rounds.length - 1];
  const unratedServed = rounds.filter((r) => r.status === "served" && !fbDone.includes(r.id)).length;
  const sessionTotal = rounds.reduce((acc, r) => acc + Number(r.total), 0);
  const currentCatId = activeCatId && visible.some((v) => v.cat.id === activeCatId)
    ? activeCatId
    : visible[0]?.cat.id ?? null;

  return (
    <div className="min-h-screen bg-white text-neutral-900 sm:bg-[#F9F9F8]">
      <div className="mx-auto min-h-screen max-w-xl bg-white sm:border-x sm:border-neutral-200/80">
        {/* Clean Minimal Sticky Header */}
        <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-white/95 backdrop-blur-sm">
          <div className="px-4 pt-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight text-neutral-900 sm:text-xl">
                  {restaurant.name}
                </h1>
              </div>
              {activeTableBadge && (
                <span className="shrink-0 rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-semibold text-neutral-700">
                  Table {activeTableBadge}
                </span>
              )}
            </div>

            {/* Search & Minimal Diet Filter */}
            <div className="mt-3 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search menu..."
                  className="h-9 w-full rounded-lg border border-transparent bg-neutral-100 pl-9 pr-8 text-sm text-neutral-900 placeholder:text-neutral-400 outline-none transition focus:border-neutral-300 focus:bg-white"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-neutral-400 hover:text-neutral-700"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="inline-flex h-9 shrink-0 items-center rounded-lg bg-neutral-100 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setDiet("all")}
                  className={`h-8 rounded-md px-2.5 transition ${
                    diet === "all" ? "bg-white text-neutral-900 shadow-xs" : "text-neutral-500"
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setDiet(diet === "veg" ? "all" : "veg")}
                  aria-label="Veg only"
                  className={`inline-flex h-8 items-center gap-1 rounded-md px-2 transition ${
                    diet === "veg" ? "bg-white text-emerald-700 shadow-xs" : "text-neutral-500"
                  }`}
                >
                  <VegMark veg />
                  <span className="hidden sm:inline">Veg</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDiet(diet === "non" ? "all" : "non")}
                  aria-label="Non-veg only"
                  className={`inline-flex h-8 items-center gap-1 rounded-md px-2 transition ${
                    diet === "non" ? "bg-white text-rose-700 shadow-xs" : "text-neutral-500"
                  }`}
                >
                  <VegMark veg={false} />
                  <span className="hidden sm:inline">Non-veg</span>
                </button>
              </div>
            </div>

            {/* Minimal Category Navigation */}
            {visible.length > 0 && (
              <div className="no-scrollbar -mx-4 mt-3 flex gap-4 overflow-x-auto px-4">
                {visible.map(({ cat }) => {
                  const isActive = currentCatId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => goTo(cat.id)}
                      className={`shrink-0 border-b-2 pb-2.5 text-xs font-semibold transition ${
                        isActive
                          ? "border-neutral-900 text-neutral-900"
                          : "border-transparent text-neutral-500 hover:text-neutral-800"
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </header>

        {/* Main Menu Content */}
        <main className={`px-4 pt-4 ${count > 0 ? "pb-28" : "pb-12"}`}>
          {sessionEnded && (
            <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
              <div className="flex items-start gap-2">
                <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <p>Aapka session khatam ho gaya hai. Naya order karne ke liye waiter se naya OTP lo.</p>
              </div>
              <button onClick={() => setSessionEnded(false)} aria-label="Dismiss">
                <XIcon className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Subtle Live Order Strip */}
          {sess && (
            <button
              type="button"
              onClick={() => setShowOrders(true)}
              className="mb-5 flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2.5 text-left transition hover:bg-emerald-50"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-neutral-900">
                    Table {sess.table} ·{" "}
                    {latestRound
                      ? `Round ${latestRound.round_no} ${STATUS_LABEL[latestRound.status]}`
                      : "Session active"}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {rounds.length} round{rounds.length === 1 ? "" : "s"} · ₹{sessionTotal}
                    {unratedServed > 0 ? ` · ${unratedServed} ready to rate` : ""}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-emerald-700">
                <span>View</span>
                <ChevronRightIcon className="h-3.5 w-3.5" />
              </span>
            </button>
          )}

          {visible.length === 0 && (
            <div className="py-16 text-center">
              <p className="text-sm font-semibold text-neutral-700">Koi dish nahi mili.</p>
              <p className="mt-1 text-xs text-neutral-400">
                Try clearing your search or switching diet filter.
              </p>
            </div>
          )}

          <div className="space-y-8">
            {visible.map(({ cat, products }) => (
              <section key={cat.id} id={`cat-${cat.id}`} className="scroll-mt-36">
                <div className="mb-2 flex items-baseline justify-between border-b border-neutral-100 pb-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900">
                    {cat.emoji} {cat.name}
                  </h2>
                  <span className="text-xs text-neutral-400">{products.length}</span>
                </div>

                <ul className="divide-y divide-neutral-100">
                  {products.map((p) => {
                    const qty = cart[p.id] ?? 0;
                    return (
                      <li
                        key={p.id}
                        className={`flex items-start justify-between gap-4 py-4 ${
                          p.is_available ? "" : "opacity-50"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <VegMark veg={p.is_veg} />
                            <h3 className="text-[15px] font-semibold leading-snug text-neutral-900">
                              {p.name}
                            </h3>
                          </div>
                          <p className="tabular-nums mt-0.5 text-sm font-semibold text-neutral-900">
                            ₹{p.price}
                          </p>
                          {p.description && (
                            <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-neutral-500">
                              {p.description}
                            </p>
                          )}

                          {p.is_available ? (
                            <div className="mt-3">
                              {qty === 0 ? (
                                <button
                                  onClick={() => setQty(p.id, 1)}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 transition hover:border-orange-600 hover:text-orange-600 active:bg-neutral-50"
                                >
                                  <PlusIcon className="h-3.5 w-3.5" />
                                  <span>Add</span>
                                </button>
                              ) : (
                                <Stepper qty={qty} onChange={(q) => setQty(p.id, q)} />
                              )}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs font-semibold text-rose-600">Sold out</p>
                          )}
                        </div>

                        <ProductImage
                          src={p.image_url}
                          alt={p.name}
                          hideIfEmpty
                          className="h-24 w-24 shrink-0 rounded-xl border border-neutral-100"
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </main>
      </div>

      {/* Minimal Floating Cart Bar */}
      {count > 0 && !showCart && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <button
            onClick={() => setShowCart(true)}
            className="mx-auto flex w-full max-w-xl items-center justify-between rounded-xl bg-neutral-900 px-4 py-3 text-white shadow-lg transition hover:bg-neutral-800 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <ShoppingBagIcon className="h-4 w-4 text-orange-400" />
              <span className="tabular-nums text-sm font-semibold">
                {count} item{count > 1 ? "s" : ""} · ₹{total}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white">
              <span>View Cart</span>
              <ChevronRightIcon className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      )}

      {/* Live Order Tracker & Feedback Sheet */}
      {showOrders && sess && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
          onClick={() => setShowOrders(false)}
        >
          <div
            className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  ● Live Session
                </p>
                <h2 className="text-base font-bold text-neutral-900">
                  Table {sess.table} · Tumhare orders
                </h2>
              </div>
              <button
                onClick={() => setShowOrders(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            {rounds.length === 0 ? (
              <p className="py-10 text-center text-sm text-neutral-500">Abhi koi round nahi.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {rounds.map((r) => (
                  <li key={r.id} className="rounded-xl border border-neutral-200 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-neutral-900">
                        Round {r.round_no}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[r.status]}`}
                      >
                        {STATUS_LABEL[r.status]}
                      </span>
                    </div>
                    <RoundProgress status={r.status} />
                    <p className="mt-2.5 text-xs text-neutral-600">
                      {r.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
                    </p>
                    <p className="tabular-nums mt-1 text-sm font-bold text-neutral-900">
                      ₹{r.total}
                    </p>

                    {r.status === "served" &&
                      (fbDone.includes(r.id) ? (
                        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircleIcon className="h-3.5 w-3.5" />
                          <span>Feedback ke liye thanks!</span>
                        </p>
                      ) : (
                        <FeedbackForm onSubmit={(rt, c) => submitFeedback(r.id, rt, c)} />
                      ))}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3 text-sm font-bold">
              <span className="text-neutral-500">Session Total</span>
              <span className="tabular-nums text-neutral-900">₹{sessionTotal}</span>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Checkout Sheet */}
      {showCart && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
          onClick={closeCart}
        >
          <div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {showForm ? (
              <>
                <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-neutral-900">Your Order</h2>
                    <p className="text-xs text-neutral-500">
                      {count} item{count > 1 ? "s" : ""} selected
                    </p>
                  </div>
                  <button
                    onClick={closeCart}
                    aria-label="Close"
                    className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                  >
                    <XIcon className="h-5 w-5" />
                  </button>
                </div>

                {cartLines.length === 0 ? (
                  <p className="py-10 text-center text-sm text-neutral-500">Cart khali hai.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-neutral-100">
                    {cartLines.map((l) => (
                      <li key={l.id} className="flex items-center gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-neutral-900">{l.name}</p>
                          <p className="tabular-nums text-xs text-neutral-500">₹{l.price}</p>
                        </div>
                        <Stepper qty={l.qty} onChange={(q) => setQty(l.id, q)} />
                        <p className="tabular-nums w-14 text-right text-sm font-semibold text-neutral-900">
                          ₹{l.qty * l.price}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-2 flex items-center justify-between border-t border-neutral-200 pt-3 text-sm font-bold">
                  <span>Total</span>
                  <span className="tabular-nums text-base text-neutral-900">₹{total}</span>
                </div>

                {qrTable ? (
                  <div className="mt-4 flex items-center justify-between rounded-lg bg-neutral-100 px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-neutral-600">Dining at</span>
                    <span className="font-bold text-neutral-900">Table {qrTable}</span>
                  </div>
                ) : (
                  <div className="mt-4">
                    <label className="block text-xs font-semibold text-neutral-700">
                      Table number
                    </label>
                    <input
                      value={table}
                      onChange={(e) => setTable(e.target.value)}
                      placeholder="Jaise 5"
                      maxLength={3}
                      inputMode="numeric"
                      readOnly={!!sess}
                      className={`mt-1.5 h-10 w-full rounded-lg border border-neutral-200 px-3 text-sm font-semibold outline-none focus:border-neutral-400 ${
                        sess ? "bg-neutral-100 text-neutral-600" : "bg-white"
                      }`}
                    />
                  </div>
                )}

                {sess && (
                  <div className="mt-4">
                    <label className="block text-xs font-semibold text-neutral-700">
                      Table {sess.table} ka OTP
                    </label>
                    <input
                      value={roundOtp}
                      onChange={(e) => setRoundOtp(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      placeholder="• • • •"
                      inputMode="numeric"
                      maxLength={4}
                      className="mt-1.5 h-11 w-full rounded-lg border border-neutral-200 px-3 text-center font-mono text-xl font-bold tracking-[0.5em] outline-none focus:border-neutral-400"
                    />
                    <p className="mt-1 text-xs text-neutral-500">
                      Har round ke liye wahi OTP dalna hoga. Nahi pata to waiter se pucho.
                    </p>
                  </div>
                )}

                {orderError && (
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    <AlertTriangleIcon className="h-4 w-4 shrink-0" />
                    <span>{orderError}</span>
                  </div>
                )}

                <div className="mt-4 space-y-2">
                  <button
                    onClick={submitOrder}
                    disabled={
                      orderState === "sending" ||
                      cartLines.length === 0 ||
                      (!!sess && roundOtp.length !== 4)
                    }
                    className="h-11 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
                  >
                    {orderState === "sending" ? "Bhej rahe hain…" : "Order submit karo"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCart(false)}
                    className="h-9 w-full text-xs font-semibold text-neutral-500 hover:text-neutral-900"
                  >
                    + Add more items
                  </button>
                </div>
              </>
            ) : (
              <div className="py-4 text-center">
                {(orderState === "otp" || orderState === "verifying") && (
                  <>
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-100 text-neutral-900">
                      <LockIcon className="h-5 w-5" />
                    </div>
                    <h2 className="mt-3 text-base font-bold text-neutral-900">
                      Waiter se OTP lo
                    </h2>
                    <p className="mt-1 text-xs text-neutral-500">
                      Waiter table {table.trim()} pe aayega aur 4 digit ka OTP batayega. Wo yahan daalo.
                    </p>
                    <input
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      placeholder="• • • •"
                      inputMode="numeric"
                      maxLength={4}
                      className="mt-4 h-12 w-full rounded-lg border border-neutral-200 px-3 text-center font-mono text-2xl font-bold tracking-[0.5em] outline-none focus:border-neutral-400"
                    />
                    {otpError && (
                      <p className="mt-2 text-xs font-semibold text-rose-600">{otpError}</p>
                    )}
                    <button
                      onClick={verifyOtp}
                      disabled={orderState === "verifying" || otpInput.length !== 4}
                      className="mt-4 h-11 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                    >
                      {orderState === "verifying" ? "Check ho raha hai…" : "Confirm karo"}
                    </button>
                    <button
                      onClick={() => {
                        setOrderState("idle");
                        setOtpError("");
                        setOtpInput("");
                      }}
                      className="mt-3 text-xs font-semibold text-neutral-500 hover:text-neutral-900"
                    >
                      Wapas jao
                    </button>
                  </>
                )}

                {orderState === "confirmed" && (
                  <>
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                      <CheckCircleIcon className="h-7 w-7" />
                    </div>
                    <h2 className="mt-3 text-lg font-bold text-neutral-900">
                      Round {confirmedRound ?? ""} confirm ho gaya!
                    </h2>
                    <p className="mt-1 text-xs text-neutral-500">
                      Your order has been sent to the kitchen.
                    </p>
                    <div className="mt-5 grid grid-cols-2 gap-2.5">
                      <button
                        onClick={closeCart}
                        className="h-10 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                      >
                        Back to Menu
                      </button>
                      <button
                        onClick={() => {
                          closeCart();
                          setShowOrders(true);
                        }}
                        className="h-10 rounded-lg bg-neutral-900 text-xs font-semibold text-white hover:bg-neutral-800"
                      >
                        Track Order
                      </button>
                    </div>
                  </>
                )}

                {orderState === "failed" && (
                  <>
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                      <ClockIcon className="h-7 w-7" />
                    </div>
                    <h2 className="mt-3 text-base font-bold text-neutral-900">
                      Order confirm nahi hua
                    </h2>
                    <p className="mt-1 text-xs text-neutral-500">{failMsg}</p>
                    <button
                      onClick={() => setOrderState("idle")}
                      className="mt-5 h-11 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700"
                    >
                      Dobara try karo
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
