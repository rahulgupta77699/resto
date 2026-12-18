"use client";

import { useState } from "react";
import { useLiveTables } from "@/lib/useLiveTables";
import RoundCard from "@/components/RoundCard";
import { RoundStatus, STATUS_FLOW, STATUS_LABEL } from "@/lib/tableTypes";
import { AlertTriangleIcon, DashboardIcon } from "./Icons";

type FilterStatus = "all" | RoundStatus;
type ViewMode = "pipeline" | "tables";

export default function DashboardOrders({
  restaurantId,
  restaurantName,
}: {
  restaurantId: string;
  restaurantName?: string;
}) {
  const { sessions, orders, loaded, error, connected, reload } = useLiveTables(restaurantId);
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [view, setView] = useState<ViewMode>("pipeline");

  const activeSessions = sessions
    .filter((s) => s.status === "active")
    .sort((a, b) => Number(a.table_number) - Number(b.table_number));

  const activeSessionIds = new Set(activeSessions.map((s) => s.id));

  const rounds = orders
    .filter((o) => o.status !== "verification_pending" && o.session_id && activeSessionIds.has(o.session_id))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  const count = (st: RoundStatus) => rounds.filter((o) => o.status === st).length;

  const filteredRounds =
    filter === "all" ? rounds : rounds.filter((o) => o.status === filter);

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
              Kitchen &amp; Orders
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
              {connected ? "Live" : "Syncing"}
            </span>
          </div>
        </div>

        <div className="hidden rounded-lg border border-neutral-200 bg-white p-0.5 lg:inline-flex">
          {(
            [
              { key: "pipeline", label: "Pipeline" },
              { key: "tables", label: "By Table" },
            ] as const
          ).map((m) => (
            <button
              key={m.key}
              onClick={() => setView(m.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                view === m.key
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 ${
          view === "pipeline" ? "lg:hidden" : ""
        }`}
      >
        {(
          [
            { key: "all", label: "All Active", n: rounds.length },
            { key: "pending", label: "Pending", n: count("pending") },
            { key: "preparing", label: "Preparing", n: count("preparing") },
            { key: "served", label: "Served", n: count("served") },
          ] as const
        ).map((t) => {
          const active = filter === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setFilter(t.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`tabular-nums rounded px-1.5 py-0.5 text-[11px] ${
                  active ? "bg-white/15 text-white" : "bg-neutral-100 text-neutral-600"
                }`}
              >
                {t.n}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loaded && !error && (
        <div className="grid gap-4 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl bg-white" />
          ))}
        </div>
      )}

      {loaded && activeSessions.length === 0 && (
        <div className="rounded-xl border border-neutral-200 bg-white px-6 py-14 text-center">
          <DashboardIcon className="mx-auto mb-3 h-7 w-7 text-neutral-300" />
          <p className="text-sm font-semibold text-neutral-800">Abhi koi table active nahi hai.</p>
          <p className="mt-1 text-xs text-neutral-500">
            Active table rounds will appear here automatically as guests verify their OTP.
          </p>
        </div>
      )}

      {loaded && activeSessions.length > 0 && view === "pipeline" && (
        <>
          <div className="hidden gap-4 lg:grid lg:grid-cols-3 lg:items-start">
            {STATUS_FLOW.map((st) => {
              const colRounds = rounds.filter((o) => o.status === st);
              const dotCls =
                st === "pending"
                  ? "bg-amber-500"
                  : st === "preparing"
                  ? "bg-sky-500"
                  : "bg-emerald-500";
              return (
                <div
                  key={st}
                  className="rounded-xl border border-neutral-200 bg-neutral-100/70 p-3"
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${dotCls}`} />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
                        {STATUS_LABEL[st]}
                      </h2>
                    </div>
                    <span className="tabular-nums rounded-md border border-neutral-200 bg-white px-2 py-0.5 text-xs font-bold text-neutral-700">
                      {colRounds.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {colRounds.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-neutral-300 bg-white/60 py-8 text-center text-xs font-medium text-neutral-400">
                        No {STATUS_LABEL[st].toLowerCase()} rounds
                      </div>
                    ) : (
                      colRounds.map((o) => (
                        <RoundCard
                          key={o.id}
                          order={o}
                          changedBy="dashboard"
                          onChanged={reload}
                          showTable
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-3 lg:hidden">
            {filteredRounds.length === 0 ? (
              <div className="rounded-xl border border-neutral-200 bg-white py-10 text-center text-sm text-neutral-500">
                No rounds in this status.
              </div>
            ) : (
              filteredRounds.map((o) => (
                <RoundCard
                  key={o.id}
                  order={o}
                  changedBy="dashboard"
                  onChanged={reload}
                  showTable
                />
              ))
            )}
          </div>
        </>
      )}

      {loaded && activeSessions.length > 0 && view === "tables" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeSessions.map((s) => {
            const tableRounds = filteredRounds.filter((o) => o.session_id === s.id);
            if (filter !== "all" && tableRounds.length === 0) return null;
            return (
              <div
                key={s.id}
                className="rounded-xl border border-neutral-200 bg-white p-4"
              >
                <div className="mb-3 flex items-center justify-between border-b border-neutral-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-bold text-white">
                      Table {s.table_number}
                    </span>
                    <span className="text-xs font-medium text-neutral-500">
                      Round {s.current_round} tak
                    </span>
                  </div>
                  <span className="font-mono text-xs font-bold text-neutral-400">
                    OTP {s.otp}
                  </span>
                </div>
                <div className="space-y-3">
                  {tableRounds.map((o) => (
                    <RoundCard
                      key={o.id}
                      order={o}
                      changedBy="dashboard"
                      onChanged={reload}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
