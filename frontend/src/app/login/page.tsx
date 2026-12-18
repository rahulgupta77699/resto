"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AlertTriangleIcon, BrandMark, EyeIcon, EyeOffIcon } from "@/components/Icons";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);

    if (error || !data.session) {
      return setError(error?.message || "Login fail ho gaya");
    }

    router.push("/dashboard");
    router.refresh();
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
            Restaurant Operations
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl lg:leading-[1.15]">
            Every table, kitchen round, and bill in one place.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-neutral-400">
            Sign in with your restaurant account to open your live kitchen board, waiter floor view, and menu studio.
          </p>
        </div>

        <div className="hidden divide-y divide-white/10 border-t border-white/10 pt-6 lg:block">
          <div className="flex items-baseline gap-4 py-3">
            <span className="font-mono text-xs font-semibold text-orange-400">01</span>
            <p className="text-sm text-neutral-300">Table-specific QR menus with live order tracking</p>
          </div>
          <div className="flex items-baseline gap-4 py-3">
            <span className="font-mono text-xs font-semibold text-orange-400">02</span>
            <p className="text-sm text-neutral-300">4-digit waiter OTP verification per table session</p>
          </div>
          <div className="flex items-baseline gap-4 py-3">
            <span className="font-mono text-xs font-semibold text-orange-400">03</span>
            <p className="text-sm text-neutral-300">Instant GST &amp; discount billing with thermal print</p>
          </div>
        </div>
      </div>

      {/* Right Form Workspace */}
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <h2 className="text-2xl font-bold tracking-tight text-neutral-900">Sign in</h2>
          <p className="mt-1.5 text-sm text-neutral-500">
            Enter your owner email and password to continue.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-neutral-700">
                Email
              </label>
              <input
                id="login-email"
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
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-neutral-700">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  required
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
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

            <button
              disabled={loading}
              className="h-11 w-full rounded-lg bg-orange-600 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
            >
              {loading ? "Please wait..." : "Login"}
            </button>
          </form>

          <p className="mt-8 border-t border-neutral-100 pt-6 text-center text-sm text-neutral-500">
            Naya restaurant?{" "}
            <Link href="/signup" className="font-semibold text-orange-600 hover:text-orange-700">
              Signup karo
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
