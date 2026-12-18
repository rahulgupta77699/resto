"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { RoundOrder, TableSession } from "@/lib/tableTypes";

// Waiter aur dashboard dono yahi use karte hain: chalu sessions + unke rounds, realtime ke saath
export function useLiveTables(restaurantId: string) {
  const supabase = useMemo(() => createClient(), []);
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [orders, setOrders] = useState<RoundOrder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);

  const load = useCallback(async () => {
    const { data: s, error: sErr } = await supabase
      .from("table_sessions")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .in("status", ["pending", "active"])
      .order("created_at");
    if (sErr) return setError(sErr.message);

    const ids = (s ?? []).map((x: { id: string }) => x.id);
    let o: RoundOrder[] = [];
    if (ids.length > 0) {
      const { data, error: oErr } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .in("session_id", ids)
        .neq("status", "cancelled")
        .order("created_at");
      if (oErr) return setError(oErr.message);
      o = (data ?? []).map((x: Record<string, unknown>) => ({ ...x, total: Number(x.total) })) as RoundOrder[];
    }

    setSessions((s ?? []) as TableSession[]);
    setOrders(o);
    setLoaded(true);
    setError("");
  }, [supabase, restaurantId]);

  useEffect(() => {
    load();
    const name = `live-${restaurantId}-${Math.random().toString(36).slice(2)}`;
    const ch = supabase
      .channel(name)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `restaurant_id=eq.${restaurantId}` },
        () => load()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "table_sessions", filter: `restaurant_id=eq.${restaurantId}` },
        () => load()
      )
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));

    const onVis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVis);
    const poll = setInterval(load, 4000);

    return () => {
      supabase.removeChannel(ch);
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(poll);
    };
  }, [supabase, restaurantId, load]);

  return { sessions, orders, loaded, error, connected, reload: load };
}