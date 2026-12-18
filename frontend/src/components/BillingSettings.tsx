"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AlertTriangleIcon, CheckCircleIcon } from "./Icons";

function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        on ? "bg-orange-600" : "bg-neutral-300"
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-all ${
          on ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

type SavedBilling = { gstOn: boolean; gstPct: string; discOn: boolean };

export default function BillingSettings({ restaurantId }: { restaurantId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState<SavedBilling>({ gstOn: false, gstPct: "5", discOn: false });
  const [gstOn, setGstOn] = useState(false);
  const [gstPct, setGstPct] = useState("5");
  const [discOn, setDiscOn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    supabase
      .from("restaurant_settings")
      .select("gst_enabled, gst_percent, discount_enabled")
      .eq("restaurant_id", restaurantId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          setStatus({ type: "error", text: error.message });
        } else if (data) {
          const initial: SavedBilling = {
            gstOn: Boolean(data.gst_enabled),
            gstPct: String(Number(data.gst_percent)),
            discOn: Boolean(data.discount_enabled),
          };
          setSaved(initial);
          setGstOn(initial.gstOn);
          setGstPct(initial.gstPct);
          setDiscOn(initial.discOn);
        }
        setLoading(false);
      });
  }, [supabase, restaurantId]);

  const isDirty = gstOn !== saved.gstOn || gstPct !== saved.gstPct || discOn !== saved.discOn;

  function cancel() {
    setGstOn(saved.gstOn);
    setGstPct(saved.gstPct);
    setDiscOn(saved.discOn);
    setStatus(null);
  }

  async function save() {
    const pct = Number(gstPct);
    if (gstOn && (gstPct.trim() === "" || !Number.isFinite(pct) || pct < 0 || pct > 100)) {
      return setStatus({
        type: "error",
        text: "GST % 0 se 100 ke beech ka number hona chahiye.",
      });
    }

    setSaving(true);
    setStatus(null);
    const payload = {
      gst_enabled: gstOn,
      gst_percent: Number.isFinite(pct) ? pct : 0,
      discount_enabled: discOn,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("restaurant_settings")
      .update(payload)
      .eq("restaurant_id", restaurantId)
      .select("restaurant_id");

    if (error) {
      setSaving(false);
      return setStatus({ type: "error", text: error.message });
    }

    if (!data || data.length === 0) {
      const { data: inserted, error: insertErr } = await supabase
        .from("restaurant_settings")
        .insert({ restaurant_id: restaurantId, ...payload })
        .select("restaurant_id");

      if (insertErr || !inserted || inserted.length === 0) {
        setSaving(false);
        return setStatus({
          type: "error",
          text: insertErr?.message || "Settings row nahi mili. billing.sql dobara run karo.",
        });
      }
    }

    const nextSaved: SavedBilling = {
      gstOn,
      gstPct: Number.isFinite(pct) ? String(pct) : "0",
      discOn,
    };
    setSaved(nextSaved);
    setGstPct(nextSaved.gstPct);
    setSaving(false);
    setStatus({ type: "success", text: "Billing & tax settings saved." });
  }

  return (
    <section id="settings-billing" className="rounded-xl border border-neutral-200 bg-white">
      <div className="border-b border-neutral-100 px-5 py-4">
        <h2 className="text-sm font-bold text-neutral-900">Billing, Tax &amp; Discounts</h2>
        <p className="mt-0.5 text-xs text-neutral-500">
          OFF karoge to waiter ko wo option dikhega hi nahi aur bill me judega bhi nahi.
        </p>
      </div>

      <div className="p-5">
        {loading ? (
          <div className="h-24 animate-pulse rounded-lg bg-neutral-100" />
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-neutral-900">GST</p>
                <p className="text-xs text-neutral-500">
                  ON hai to bill me apne aap (discount ke baad) lagega.
                </p>
              </div>
              <Switch
                on={gstOn}
                onChange={(v) => {
                  setGstOn(v);
                  setStatus(null);
                }}
              />
            </div>

            {gstOn && (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50/60 p-3.5">
                <label className="block text-xs font-semibold text-neutral-700">
                  GST Percentage (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={gstPct}
                  onChange={(e) => {
                    setGstPct(e.target.value);
                    setStatus(null);
                  }}
                  placeholder="e.g. 5, 12, 18"
                  className="mt-1.5 h-10 w-full max-w-[180px] rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus:border-neutral-400"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-4 border-t border-neutral-100 pt-4">
              <div>
                <p className="text-sm font-semibold text-neutral-900">Waiter Discount</p>
                <p className="text-xs text-neutral-500">
                  ON hai to waiter bill banate waqt optional discount (₹ ya %) de sakta hai.
                </p>
              </div>
              <Switch
                on={discOn}
                onChange={(v) => {
                  setDiscOn(v);
                  setStatus(null);
                }}
              />
            </div>

            {status && (
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  status.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {status.type === "success" ? (
                  <CheckCircleIcon className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangleIcon className="h-4 w-4 shrink-0" />
                )}
                <span>{status.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-100 pt-4">
              {isDirty && (
                <button
                  type="button"
                  onClick={cancel}
                  disabled={saving}
                  className="h-9 rounded-lg border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={save}
                disabled={saving || !isDirty}
                className="h-9 rounded-lg bg-neutral-900 px-4 text-xs font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-40"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
