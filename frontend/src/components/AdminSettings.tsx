"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import BillingSettings from "@/components/BillingSettings";
import QRModal from "@/components/QRModal";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  LogOutIcon,
  MenuBookIcon,
  QrCodeIcon,
  TableGridIcon,
} from "./Icons";

type RestaurantInfo = { id: string; name: string; slug: string; table_count: number };

export default function AdminSettings({
  restaurant,
  email,
  origin,
  categoryCount,
  productCount,
  availableCount,
  onRestaurantUpdated,
  onOpenTablesTab,
}: {
  restaurant: RestaurantInfo;
  email: string;
  origin: string;
  categoryCount: number;
  productCount: number;
  availableCount: number;
  onRestaurantUpdated: (next: { name: string; table_count: number }) => void;
  onOpenTablesTab: () => void;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  // --- Profile state ---
  const [name, setName] = useState(restaurant.name);
  const [tableCount, setTableCount] = useState(String(restaurant.table_count));
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const profileDirty =
    name.trim() !== restaurant.name || tableCount.trim() !== String(restaurant.table_count);

  function cancelProfile() {
    setName(restaurant.name);
    setTableCount(String(restaurant.table_count));
    setProfileStatus(null);
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    const count = Number(tableCount);
    if (!trimmedName) {
      return setProfileStatus({ type: "error", text: "Restaurant ka naam khali nahi ho sakta." });
    }
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      return setProfileStatus({
        type: "error",
        text: "Table count 1 se 100 ke beech ek poora number hona chahiye.",
      });
    }

    setSavingProfile(true);
    setProfileStatus(null);
    const { error } = await supabase
      .from("restaurants")
      .update({ name: trimmedName, table_count: count })
      .eq("id", restaurant.id);
    setSavingProfile(false);

    if (error) {
      return setProfileStatus({ type: "error", text: error.message });
    }

    onRestaurantUpdated({ name: trimmedName, table_count: count });
    setName(trimmedName);
    setTableCount(String(count));
    setProfileStatus({ type: "success", text: "Restaurant profile updated." });
    router.refresh();
  }

  // --- Menu & QR ---
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [showQR, setShowQR] = useState(false);
  const menuUrl = `${origin}/menu/${restaurant.slug}`;

  async function copyLink() {
    setCopyError("");
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(menuUrl);
      } else {
        const el = document.createElement("textarea");
        el.value = menuUrl;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError("Copy nahi ho paya. Link manually select karke copy karein.");
    }
  }

  // --- Account / Security ---
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [pwStatus, setPwStatus] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const pwDirty = newPassword.length > 0 || confirmPassword.length > 0;

  function cancelPassword() {
    setNewPassword("");
    setConfirmPassword("");
    setPwStatus(null);
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      return setPwStatus({ type: "error", text: "Password kam se kam 6 characters ka hona chahiye." });
    }
    if (newPassword !== confirmPassword) {
      return setPwStatus({ type: "error", text: "Dono passwords match nahi kar rahe." });
    }

    setSavingPw(true);
    setPwStatus(null);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPw(false);

    if (error) {
      return setPwStatus({ type: "error", text: error.message });
    }
    setNewPassword("");
    setConfirmPassword("");
    setPwStatus({ type: "success", text: "Password successfully updated." });
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const navItems = [
    { id: "settings-profile", label: "Restaurant Profile" },
    { id: "settings-menu", label: "Menu & QR Access" },
    { id: "settings-billing", label: "Billing & Taxes" },
    { id: "settings-account", label: "Account & Security" },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[210px_1fr] lg:items-start">
      {/* Section Anchor Navigation */}
      <nav
        aria-label="Settings sections"
        className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-20 lg:flex-col lg:overflow-visible"
      >
        {navItems.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="shrink-0 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 transition hover:border-neutral-300 hover:text-neutral-900 lg:border-transparent lg:bg-transparent lg:hover:bg-neutral-100"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* Settings Sections */}
      <div className="space-y-5">
        {/* 1. Restaurant Profile */}
        <section
          id="settings-profile"
          className="scroll-mt-24 rounded-xl border border-neutral-200 bg-white"
        >
          <div className="border-b border-neutral-100 px-5 py-4">
            <h2 className="text-sm font-bold text-neutral-900">Restaurant Profile</h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Update your public restaurant name and dining floor table capacity.
            </p>
          </div>

          <form onSubmit={saveProfile} className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settings-rest-name"
                  className="block text-xs font-semibold text-neutral-700"
                >
                  Restaurant Name
                </label>
                <input
                  id="settings-rest-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setProfileStatus(null);
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus:border-neutral-400"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-table-count"
                  className="block text-xs font-semibold text-neutral-700"
                >
                  Total Dining Tables (1–100)
                </label>
                <input
                  id="settings-table-count"
                  type="number"
                  min={1}
                  max={100}
                  value={tableCount}
                  onChange={(e) => {
                    setTableCount(e.target.value);
                    setProfileStatus(null);
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus:border-neutral-400"
                />
              </div>
            </div>

            {profileStatus && (
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  profileStatus.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {profileStatus.type === "success" ? (
                  <CheckCircleIcon className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangleIcon className="h-4 w-4 shrink-0" />
                )}
                <span>{profileStatus.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-100 pt-4">
              {profileDirty && (
                <button
                  type="button"
                  onClick={cancelProfile}
                  disabled={savingProfile}
                  className="h-9 rounded-lg border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={savingProfile || !profileDirty}
                className="h-9 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white transition hover:bg-orange-700 disabled:opacity-40"
              >
                {savingProfile ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </section>

        {/* 2. Menu & QR Access */}
        <section
          id="settings-menu"
          className="scroll-mt-24 rounded-xl border border-neutral-200 bg-white"
        >
          <div className="border-b border-neutral-100 px-5 py-4">
            <h2 className="text-sm font-bold text-neutral-900">Menu &amp; QR Access</h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Manage your public QR menu link, preview customer experience, and print table codes.
            </p>
          </div>

          <div className="space-y-4 p-5">
            <div className="grid grid-cols-3 divide-x divide-neutral-200 rounded-lg border border-neutral-200 bg-neutral-50/70">
              <div className="p-3">
                <p className="text-[11px] font-medium text-neutral-500">Categories</p>
                <p className="tabular-nums mt-0.5 text-base font-bold text-neutral-900">
                  {categoryCount}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] font-medium text-neutral-500">Total Dishes</p>
                <p className="tabular-nums mt-0.5 text-base font-bold text-neutral-900">
                  {productCount}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] font-medium text-neutral-500">Available Now</p>
                <p className="tabular-nums mt-0.5 text-base font-bold text-emerald-700">
                  {availableCount}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-neutral-700">
                Public Menu URL <span className="font-normal text-neutral-400">({restaurant.slug})</span>
              </p>
              <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="flex-1 break-all rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-700">
                  {menuUrl}
                </code>
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                >
                  {copied ? (
                    <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <CopyIcon className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? "Copied" : "Copy Link"}</span>
                </button>
              </div>
              {copyError && <p className="mt-1 text-xs text-rose-600">{copyError}</p>}
              <p className="mt-1.5 text-[11px] text-neutral-500">
                Har table ka QR code alag hota hai (`?table=1`, `?table=2`…). General link ke liye upar wala URL use karein.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-neutral-100 pt-4">
              <button
                type="button"
                onClick={() => setShowQR(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 text-xs font-semibold text-white hover:bg-neutral-800"
              >
                <QrCodeIcon className="h-3.5 w-3.5" />
                <span>General QR Code</span>
              </button>
              <button
                type="button"
                onClick={onOpenTablesTab}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <TableGridIcon className="h-3.5 w-3.5" />
                <span>Per-Table QRs</span>
              </button>
              <Link
                href="/dashboard/menu"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <MenuBookIcon className="h-3.5 w-3.5" />
                <span>Edit Menu</span>
              </Link>
              <Link
                href={`/menu/${restaurant.slug}?table=1`}
                target="_blank"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <ExternalLinkIcon className="h-3.5 w-3.5" />
                <span>Preview Menu</span>
              </Link>
            </div>
          </div>
        </section>

        {/* 3. Billing, Tax & Discounts */}
        <BillingSettings restaurantId={restaurant.id} />

        {/* 4. Account & Security */}
        <section
          id="settings-account"
          className="scroll-mt-24 rounded-xl border border-neutral-200 bg-white"
        >
          <div className="border-b border-neutral-100 px-5 py-4">
            <h2 className="text-sm font-bold text-neutral-900">Account &amp; Security</h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Manage your owner login credentials and active session.
            </p>
          </div>

          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50/70 px-3.5 py-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
                  Signed-in Owner Email
                </p>
                <p className="mt-0.5 text-sm font-semibold text-neutral-900">
                  {email || "Owner account"}
                </p>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-rose-600 hover:border-rose-200 hover:bg-rose-50"
              >
                <LogOutIcon className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            <form onSubmit={savePassword} className="space-y-3 border-t border-neutral-100 pt-4">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Change Password
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="settings-new-pw"
                    className="block text-xs font-semibold text-neutral-700"
                  >
                    New Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="settings-new-pw"
                      type={showPw ? "text" : "password"}
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        setPwStatus(null);
                      }}
                      placeholder="Min 6 characters"
                      className="h-10 w-full rounded-lg border border-neutral-200 bg-white pl-3 pr-10 text-sm outline-none focus:border-neutral-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1.5 text-neutral-400 hover:text-neutral-700"
                    >
                      {showPw ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-confirm-pw"
                    className="block text-xs font-semibold text-neutral-700"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="settings-confirm-pw"
                    type={showPw ? "text" : "password"}
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPwStatus(null);
                    }}
                    placeholder="Re-enter password"
                    className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-400"
                  />
                </div>
              </div>

              {pwStatus && (
                <div
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                    pwStatus.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {pwStatus.type === "success" ? (
                    <CheckCircleIcon className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangleIcon className="h-4 w-4 shrink-0" />
                  )}
                  <span>{pwStatus.text}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {pwDirty && (
                  <button
                    type="button"
                    onClick={cancelPassword}
                    disabled={savingPw}
                    className="h-9 rounded-lg border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingPw || !pwDirty}
                  className="h-9 rounded-lg bg-neutral-900 px-4 text-xs font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-40"
                >
                  {savingPw ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>

      {showQR && (
        <QRModal
          slug={restaurant.slug}
          restaurantName={restaurant.name}
          onClose={() => setShowQR(false)}
        />
      )}
    </div>
  );
}
