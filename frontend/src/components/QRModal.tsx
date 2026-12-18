"use client";
import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { AlertTriangleIcon, CheckIcon, CopyIcon, DownloadIcon, XIcon } from "./Icons";

export default function QRModal({
  slug,
  restaurantName,
  onClose,
}: {
  slug: string;
  restaurantName: string;
  onClose: () => void;
}) {
  const [base, setBase] = useState(() =>
    typeof window !== "undefined" ? window.location.origin : ""
  );
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const link = `${base.replace(/\/+$/, "")}/menu/${slug}`;
  const isLocal = /localhost|127\.0\.0\.1/.test(link);

  function download() {
    const c = canvasRef.current;
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${restaurantName || "menu"}-qr.png`;
    a.click();
  }

  async function copy() {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(link);
      } else {
        const el = document.createElement("textarea");
        el.value = link;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-t-2xl bg-white p-5 text-neutral-900 sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              {restaurantName}
            </p>
            <h3 className="text-base font-bold">Menu QR Code</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex justify-center rounded-xl border border-neutral-200 bg-neutral-50 p-4">
          <QRCodeCanvas ref={canvasRef} value={link} size={220} marginSize={2} />
        </div>

        <p className="mt-3 break-all rounded-lg bg-neutral-100 px-3 py-2 text-center font-mono text-[11px] text-neutral-700">
          {link}
        </p>

        <label className="mt-3.5 block text-xs font-semibold text-neutral-600">
          Website base URL (deploy ke baad apna domain daalo)
          <input
            value={base}
            onChange={(e) => setBase(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 px-3 text-sm text-neutral-900 outline-none focus:border-neutral-400"
          />
        </label>

        {isLocal && (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Ye localhost link hai, customer ke phone me nahi khulega. Phone pe test karne ke liye
              base URL me apne PC ka IP daalo (jaise http://192.168.1.5:3000), ya website deploy karo.
            </span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            onClick={copy}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            {copied ? <CheckIcon className="h-4 w-4 text-emerald-600" /> : <CopyIcon className="h-4 w-4" />}
            <span>{copied ? "Copied" : "Copy link"}</span>
          </button>
          <button
            onClick={download}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-orange-600 text-xs font-semibold text-white hover:bg-orange-700"
          >
            <DownloadIcon className="h-4 w-4" />
            <span>Download QR</span>
          </button>
        </div>
      </div>
    </div>
  );
}
