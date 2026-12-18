"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { SearchIcon, TrashIcon, XIcon } from "./Icons";

export async function fetchImages(q: string): Promise<string[]> {
  try {
    const res = await fetch(`/api/image?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    return data.images ?? [];
  } catch {
    return [];
  }
}

export default function ImagePicker({
  initialQuery,
  onSelect,
  onClose,
}: {
  initialQuery: string;
  onSelect: (src: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [url, setUrl] = useState("");

  useEffect(() => {
    let alive = true;
    fetchImages(initialQuery).then((imgs) => {
      if (alive) {
        setResults(imgs);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [initialQuery]);

  function search(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    fetchImages(query).then((imgs) => {
      setResults(imgs);
      setLoading(false);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 text-neutral-900 sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <h3 className="text-base font-bold">Image change karo</h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={search} className="mt-4 flex gap-2">
          <div className="relative min-w-0 flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Dish ka naam likho"
              className="h-10 w-full rounded-lg border border-neutral-200 pl-9 pr-3 text-sm outline-none focus:border-neutral-400"
            />
          </div>
          <button className="h-10 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700">
            Search
          </button>
        </form>

        <div className="mt-4">
          {loading ? (
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="aspect-square animate-pulse rounded-lg bg-neutral-100" />
              ))}
            </div>
          ) : results.length === 0 ? (
            <p className="rounded-lg bg-neutral-50 py-8 text-center text-sm text-neutral-500">
              Koi image nahi mili. Dusra naam try karo ya neeche link paste karo.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {results.map((src) => (
                <button
                  key={src}
                  onClick={() => onSelect(src)}
                  className="aspect-square overflow-hidden rounded-lg border border-neutral-200 transition hover:ring-2 hover:ring-orange-600"
                >
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 space-y-3 border-t border-neutral-200 pt-4">
          <div className="flex gap-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Image link paste karo (https://...)"
              className="h-10 min-w-0 flex-1 rounded-lg border border-neutral-200 px-3 text-sm outline-none focus:border-neutral-400"
            />
            <button
              onClick={() => url.trim() && onSelect(url.trim())}
              className="h-10 rounded-lg bg-neutral-900 px-4 text-xs font-semibold text-white hover:bg-neutral-800"
            >
              Use
            </button>
          </div>
          <button
            onClick={() => onSelect("")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700"
          >
            <TrashIcon className="h-3.5 w-3.5" />
            <span>Image hata do</span>
          </button>
        </div>
      </div>
    </div>
  );
}
