"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLiveTables } from "@/lib/useLiveTables";
import RoundCard from "@/components/RoundCard";
import BillModal from "@/components/BillModal";
import BillView from "@/components/BillView";
import { Bill, TableSession } from "@/lib/tableTypes";
import { AlertTriangleIcon, HistoryReceiptIcon, LockIcon, WaiterBellIcon, XIcon } from "./Icons";

type FloorFilter = "all" | "active" | "pending" | "free";

export default function WaiterBoard({
  restaurantId,
  restaurantName,
}: {
  restaurantId: string;
  restaurantName?: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const { sessions, orders, loaded, error, connected, reload } = useLiveTables(restaurantId);
  const [tableCount, setTableCount] = useState(10);
  const [selected, setSelected] = useState<string | null>(null);
  const [floorFilter, setFloorFilter] = useState<FloorFilter>("all");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  const [billFor, setBillFor] = useState<TableSession | null>(null);
  const [bill, setBill] = useState<Bill | null>(null);

  useEffect(() => {
    supabase
      .from("restaurants")
      .select("table_count")
      .eq("id", restaurantId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.table_count) setTableCount(Number(data.table_count));
      });
  }, [supabase, restaurantId]);

  const sessionByTable = useMemo(() => {
    const m = new Map<string, TableSession>();
    sessions.forEach((s) => m.set(s.table_number, s));
    return m;
  }, [sessions]);

  const tableNumbers = useMemo(() => {
    const set = new Set<number>();
    for (let i = 1; i <= tableCount; i++) set.add(i);
    sessions.forEach((s) => set.add(Number(s.table_number)));
    return Array.from(set).sort((a, b) => a - b);
  }, [tableCount, sessions]);

  const filteredTables = useMemo(() => {
    return tableNumbers.filter((n) => {
      if (floorFilter === "all") return true;
      const s = sessionByTable.get(String(n));
      if (floorFilter === "free") return !s;
      return s?.status === floorFilter;
    });
  }, [tableNumbers, sessionByTable, floorFilter]);

  const requests = orders.filter(
    (o) =>
      o.status === "verification_pending" &&
      sessions.find((s) => s.id === o.session_id)?.status === "pending"
  );

  async function closeTable(s: TableSession) {
    const notServed = orders.filter(
      (o) => o.session_id === s.id && (o.status === "pending" || o.status === "preparing")
    ).length;
    const msg = notServed
      ? `Table ${s.table_number} pe ${notServed} round abhi served nahi hue. Bina bill ke band karna hai?`
      : `Table ${s.table_number} bina bill ke band karna hai? Pakka?`;
    if (!window.confirm(msg)) return;

    setBusy(true);
    setActionError("");
    const { error: err } = await supabase.rpc("close_table", { p_session_id: s.id });
    setBusy(false);
    if (err) return setActionError(err.message);
    setSelected(null);
    reload();
  }

  async function cancelRequest(s: TableSession) {
    if (!window.confirm(`Table ${s.table_number} ki request cancel karni hai?`)) return;
    setBusy(true);
    setActionError("");
    const { error: err } = await supabase.rpc("close_table", { p_session_id: s.id });
    setBusy(false);
    if (err) return setActionError(err.message);
    reload();
  }

  const selectedSession = selected ? sessionByTable.get(selected) : undefined;
  const selectedRounds = selectedSession
    ? orders
        .filter((o) => o.session_id === selectedSession.id && o.status !== "verification_pending")
        .sort((a, b) => (a.round_no ?? 0) - (b.round_no ?? 0))
    : [];
  const selectedSubtotal = selectedRounds.reduce((acc, r) => acc + Number(r.total), 0);

  const billRounds = billFor
    ? orders
        .filter((o) => o.session_id === billFor.id && o.status !== "verification_pending")
        .sort((a, b) => (a.round_no ?? 0) - (b.round_no ?? 0))
    : [];
  const billUnserved = billRounds.filter((o) => o.status === "pending" || o.status === "preparing").length;

  const inspectorBody = selected ? (
    <div className="flex flex-col">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-3.5">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            Table Inspector
          </span>
          <h2 className="text-lg font-bold text-neutral-900">Table {selected}</h2>
        </div>
        <button
          onClick={() => setSelected(null)}
          aria-label="Close"
          className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
        >
          <XIcon className="h-5 w-5" />
        </button>
      </div>

      {!selectedSession ? (
        <div className="py-10 text-center">
          <p className="text-sm font-semibold text-neutral-700">Ye table abhi Free hai.</p>
          <p className="mt-1 text-xs text-neutral-400">Waiting for guest QR check-in.</p>
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-neutral-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-300">
              <LockIcon className="h-4 w-4 text-orange-400" />
              <span>Session OTP</span>
            </div>
            <span className="font-mono text-2xl font-bold tracking-[0.25em] text-orange-400">
              {selectedSession.otp}
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {selectedRounds.length === 0 ? (
              <p className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-4 text-center text-xs text-neutral-500">
                Abhi koi round confirm nahi hua (customer ka OTP baaki hai).
              </p>
            ) : (
              selectedRounds.map((o) => (
                <RoundCard key={o.id} order={o} changedBy="waiter" onChanged={reload} />
              ))
            )}
          </div>

          <div className="mt-5 border-t border-neutral-200 pt-4">
            {selectedRounds.length > 0 && (
              <>
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="font-semibold text-neutral-500">Running Total</span>
                  <span className="tabular-nums text-lg font-bold text-neutral-900">
                    ₹{selectedSubtotal}
                  </span>
                </div>
                <button
                  onClick={() => setBillFor(selectedSession)}
                  disabled={busy}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-orange-600 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-50"
                >
                  <HistoryReceiptIcon className="h-4 w-4" />
                  <span>Generate Bill</span>
                </button>
              </>
            )}

            <button
              onClick={() => closeTable(selectedSession)}
              disabled={busy}
              className={`h-10 w-full rounded-lg text-xs font-semibold transition disabled:opacity-50 ${
                selectedRounds.length > 0
                  ? "mt-2 border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                  : "bg-rose-600 text-white hover:bg-rose-700"
              }`}
            >
              {busy ? "Wait…" : "Bina bill ke table band karo"}
            </button>
          </div>
        </>
      )}
    </div>
  ) : null;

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
              Waiter &amp; Floor POS
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                connected
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-neutral-200 bg-white text-neutral-500"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connected ? "bg-emerald-600" : "bg-neutral-400"
                }`}
              />
              {connected ? "Live" : "Connect ho raha hai…"}
            </span>
          </div>
        </div>

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { key: "all", label: `All (${tableNumbers.length})` },
              { key: "active", label: "Active" },
              { key: "pending", label: "OTP Pending" },
              { key: "free", label: "Free" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              onClick={() => setFloorFilter(f.key)}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                floorFilter === f.key
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {actionError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {requests.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-amber-900">
            Naye Requests · Verify Guest ({requests.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {requests.map((o) => {
              const s = sessions.find((x) => x.id === o.session_id);
              if (!s) return null;
              return (
                <div
                  key={o.id}
                  className="flex flex-col justify-between rounded-xl border border-amber-200 bg-white p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                        Table {o.table_number}
                      </span>
                      <span className="text-xs text-neutral-400">
                        {new Date(o.created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-neutral-600">
                      Table pe jaake dekho koi baitha hai ya nahi. Hai to ye OTP customer ko batao:
                    </p>
                    <div className="my-3 rounded-lg bg-neutral-900 py-2.5 text-center">
                      <span className="font-mono text-3xl font-bold tracking-[0.35em] text-orange-400">
                        {s.otp}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-neutral-700">
                      {o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")} ·{" "}
                      <span className="font-bold text-neutral-900">₹{o.total}</span>
                    </p>
                  </div>
                  {s.status === "pending" && (
                    <button
                      onClick={() => cancelRequest(s)}
                      disabled={busy}
                      className="mt-3 w-full rounded-lg border border-rose-200 bg-white py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                    >
                      Cancel (koi nahi baitha)
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {!loaded && !error && (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      )}

      {loaded && (
        <div className="grid gap-5 lg:grid-cols-[1fr_380px] lg:items-start">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {filteredTables.map((n) => {
              const s = sessionByTable.get(String(n));
              const rounds = s
                ? orders.filter((o) => o.session_id === s.id && o.status !== "verification_pending")
                : [];
              const open = rounds.filter(
                (o) => o.status === "pending" || o.status === "preparing"
              ).length;
              const isSelected = selected === String(n);

              let cls = "border-neutral-200 bg-white hover:border-neutral-300";
              let dot = "bg-neutral-300";
              let statusText = "Free";

              if (s?.status === "pending") {
                cls = "border-amber-300 bg-amber-50/60";
                dot = "bg-amber-500";
                statusText = "OTP baaki";
              } else if (s?.status === "active") {
                cls = "border-emerald-300 bg-emerald-50/50";
                dot = "bg-emerald-600";
                statusText = `Active · R${s.current_round}`;
              }

              return (
                <button
                  key={n}
                  onClick={() => setSelected(String(n))}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${cls} ${
                    isSelected ? "border-orange-600 ring-2 ring-orange-600" : ""
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-base font-bold text-neutral-900">T{n}</span>
                    <span className={`h-2 w-2 rounded-full ${dot}`} />
                  </div>
                  <p className="mt-2 text-xs font-semibold text-neutral-700">{statusText}</p>
                  <div className="mt-2 flex w-full items-center justify-between text-[11px]">
                    {s ? (
                      <span className="font-mono font-bold text-neutral-900">OTP {s.otp}</span>
                    ) : (
                      <span className="text-neutral-400">Available</span>
                    )}
                    {open > 0 && (
                      <span className="rounded bg-orange-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {open} open
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <aside className="hidden lg:sticky lg:top-20 lg:block">
            <div className="rounded-xl border border-neutral-200 bg-white p-5">
              {selected ? (
                inspectorBody
              ) : (
                <div className="py-12 text-center">
                  <WaiterBellIcon className="mx-auto mb-2.5 h-7 w-7 text-neutral-300" />
                  <p className="text-sm font-bold text-neutral-800">Select a table</p>
                  <p className="mt-1 text-xs text-neutral-500">
                    Click any table tile to inspect rounds, verify OTP, or generate the bill.
                  </p>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {selected && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 lg:hidden"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5"
            onClick={(e) => e.stopPropagation()}
          >
            {inspectorBody}
          </div>
        </div>
      )}

      {billFor && (
        <BillModal
          session={billFor}
          rounds={billRounds}
          unserved={billUnserved}
          onClose={() => setBillFor(null)}
          onBilled={(b) => {
            setBillFor(null);
            setSelected(null);
            setBill(b);
            reload();
          }}
        />
      )}

      {bill && <BillView bill={bill} onClose={() => setBill(null)} />}
    </div>
  );
}
