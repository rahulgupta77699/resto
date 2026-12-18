"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  AlertTriangleIcon,
  BrandMark,
  CheckCircleIcon,
  EyeIcon,
  EyeOffIcon,
} from "@/components/Icons";

export default function SignupPage() {
  const router = useRouter();
  const supabase = createClient();

  const [restaurantName, setRestaurantName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { restaurant_name: restaurantName.trim() } },
    });
    setLoading(false);

    if (error) return setError(error.message);

    if (data.session) {
      router.push("/dashboard");
      router.refresh();
    } else {
      setInfo("Account ban gaya! Email check karke verify link pe click karo.");
    }
  }

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="flex flex-col justify-between bg-neutral-900 px-6 py-7 text-white lg:p-12 xl:p-16">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600 text-white">
            <BrandMark className="h-5 w-5" />
          </div>
          <span className="text-base font-bold tracking-tight">TableOS</span>
        </div>

        <div className="my-6 max-w-md lg:my-0">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-400">
            Create Workspace
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl lg:leading-[1.15]">
            Launch your restaurant&apos;s QR dining desk in under a minute.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-neutral-400">
            Your restaurant name appears automatically at the top of your dashboard, customer QR menu, and printed receipts.
          </p>
        </div>

        <div className="hidden divide-y divide-white/10 border-t border-white/10 pt-6 lg:block">
          <div className="flex items-baseline gap-4 py-3">
            <span className="font-mono text-xs font-semibold text-orange-400">01</span>
            <p className="text-sm text-neutral-300">Dedicated workspace isolated to your restaurant</p>
          </div>
          <div className="flex items-baseline gap-4 py-3">
            <span className="font-mono text-xs font-semibold text-orange-400">02</span>
            <p className="text-sm text-neutral-300">Auto-generated table QR codes &amp; dish imagery</p>
          </div>
          <div className="flex items-baseline gap-4 py-3">
            <span className="font-mono text-xs font-semibold text-orange-400">03</span>
            <p className="text-sm text-neutral-300">Real-time kitchen sync across phone &amp; desktop</p>
          </div>
        </div>
      </div>

      {/* Right Form Workspace */}
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <h2 className="text-2xl font-bold tracking-tight text-neutral-900">
            Restaurant Signup
          </h2>
          <p className="mt-1.5 text-sm text-neutral-500">
            Set up your restaurant profile and owner login.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div>
              <label htmlFor="signup-restaurant" className="mb-1.5 block text-xs font-semibold text-neutral-700">
                Restaurant Name
              </label>
              <input
                id="signup-restaurant"
                required
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                placeholder="Restaurant ka naam"
                className="h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 text-sm text-neutral-900 placeholder:text-neutral-400 outline-none transition focus:border-neutral-400"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="mb-1.5 block text-xs font-semibold text-neutral-700">
                Email
              </label>
              <input
                id="signup-email"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@restaurant.com"
                className="h-11 w-full rounded-lg border border-neutral-200 bg-white px-3.5 text-sm text-neutral-900 placeholder:text-neutral-400 outline-none transition focus:border-neutral-400"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="mb-1.5 block text-xs font-semibold text-neutral-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  required
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Kam se kam 6 character"
                  className="h-11 w-full rounded-lg border border-neutral-200 bg-white pl-3.5 pr-11 text-sm text-neutral-900 placeholder:text-neutral-400 outline-none transition focus:border-neutral-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                >
                  {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{info}</span>
              </div>
            )}

            <button
              disabled={loading}
              className="mt-2 h-11 w-full rounded-lg bg-orange-600 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
            >
              {loading ? "Please wait..." : "Sign up"}
            </button>
          </form>

          <p className="mt-8 border-t border-neutral-100 pt-6 text-center text-sm text-neutral-500">
            Pehle se account hai?{" "}
            <Link href="/login" className="font-semibold text-orange-600 hover:text-orange-700">
              Login karo
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
