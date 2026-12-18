"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Category, Product, Restaurant, guessEmoji } from "@/lib/types";
import ImagePicker, { fetchImages } from "@/components/ImagePicker";
import ProductImage from "@/components/ProductImage";
import QRModal from "@/components/QRModal";
import VegMark from "@/components/VegMark";
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  ImageIcon,
  PlusIcon,
  QrCodeIcon,
  TrashIcon,
  XIcon,
} from "./Icons";

export default function MenuEditor({
  restaurant,
  email,
}: {
  restaurant: Restaurant;
  email: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const rid = restaurant.id;

  const [name, setName] = useState(restaurant.name);
  const [cats, setCats] = useState<Category[]>([]);
  const [prods, setProds] = useState<Product[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [showQR, setShowQR] = useState(false);
  const [showAddDish, setShowAddDish] = useState(false);
  const [pickerFor, setPickerFor] = useState<Product | null>(null);

  const [newCat, setNewCat] = useState("");
  const [pName, setPName] = useState("");
  const [pPrice, setPPrice] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pVeg, setPVeg] = useState(true);

  const load = useCallback(async () => {
    const [c, p] = await Promise.all([
      supabase.from("categories").select("*").eq("restaurant_id", rid).order("position").order("created_at"),
      supabase.from("products").select("*").eq("restaurant_id", rid).order("created_at", { ascending: false }),
    ]);
    if (c.error || p.error) {
      setError((c.error || p.error)!.message);
      return;
    }
    const cd = c.data as Category[];
    setCats(cd);
    setProds((p.data as Product[]).map((x) => ({ ...x, price: Number(x.price) })));
    setActiveId((prev) => (prev && cd.some((x) => x.id === prev) ? prev : cd[0]?.id ?? null));
    setLoaded(true);
    setError("");
  }, [supabase, rid]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    const ch = supabase.channel(`editor-${rid}`);
    for (const table of ["categories", "products"]) {
      ch.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `restaurant_id=eq.${rid}` },
        () => load()
      );
    }
    ch.subscribe();
    return () => {
      clearTimeout(t);
      supabase.removeChannel(ch);
    };
  }, [supabase, rid, load]);

  const activeCat = cats.find((c) => c.id === activeId) ?? null;
  const catProds = prods.filter((p) => p.category_id === activeCat?.id);

  const vegCount = prods.filter((p) => p.is_veg).length;
  const nonCount = prods.length - vegCount;

  async function run(q: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await q;
    if (error) setError(error.message);
    else await load();
  }

  /* ---------- restaurant ---------- */
  const saveName = async (v: string) => {
    const n = v.trim() || "My Restaurant";
    setName(n);
    await run(supabase.from("restaurants").update({ name: n }).eq("id", rid));
    router.refresh();
  };

  /* ---------- categories ---------- */
  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    const n = newCat.trim();
    if (!n) return;
    setNewCat("");
    const { data, error } = await supabase
      .from("categories")
      .insert({ restaurant_id: rid, name: n, emoji: guessEmoji(n), position: cats.length })
      .select()
      .single();
    if (error) return setError(error.message);
    setActiveId(data.id);
    load();
  }

  const renameCategory = (id: string, v: string) =>
    v.trim() && run(supabase.from("categories").update({ name: v.trim() }).eq("id", id));

  function deleteCategory(id: string) {
    if (!confirm("Ye category aur uske saare products delete ho jayenge. Pakka?")) return;
    run(supabase.from("categories").delete().eq("id", id));
  }

  /* ---------- products ---------- */
  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    const n = pName.trim();
    if (!n || !activeCat) return;
    const { data, error } = await supabase
      .from("products")
      .insert({
        restaurant_id: rid,
        category_id: activeCat.id,
        name: n,
        description: pDesc.trim(),
        price: Number(pPrice) || 0,
        is_veg: pVeg,
      })
      .select()
      .single();
    if (error) return setError(error.message);

    setPName("");
    setPPrice("");
    setPDesc("");
    setShowAddDish(false);
    load();

    const imgs = await fetchImages(n);
    if (imgs[0]) await supabase.from("products").update({ image_url: imgs[0] }).eq("id", data.id);
    load();
  }

  const patchProduct = (id: string, patch: Partial<Product>) =>
    run(supabase.from("products").update(patch).eq("id", id));

  function deleteProduct(id: string) {
    if (!confirm("Ye product delete karna hai?")) return;
    run(supabase.from("products").delete().eq("id", id));
  }

  if (!loaded) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-14 rounded-xl bg-white" />
        <div className="grid gap-5 md:grid-cols-[260px_1fr]">
          <div className="h-72 rounded-xl bg-white" />
          <div className="h-96 rounded-xl bg-white" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Studio Top Bar */}
      <div className="flex flex-col gap-3 border-b border-neutral-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
            Menu Studio · {email}
          </p>
          <input
            key={name}
            defaultValue={name}
            onBlur={(e) => e.target.value.trim() !== name && saveName(e.target.value)}
            aria-label="Restaurant name"
            className="mt-0.5 w-full max-w-md rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 -ml-1.5 text-xl font-bold tracking-tight text-neutral-900 transition hover:border-neutral-300 focus:border-neutral-400 focus:bg-white focus:outline-none sm:text-2xl"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="mr-2 hidden items-center gap-2 text-xs font-semibold sm:flex">
            <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-neutral-700">
              <VegMark veg /> {vegCount}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-neutral-700">
              <VegMark veg={false} /> {nonCount}
            </span>
          </div>
          <Link
            href={`/menu/${restaurant.slug}?table=1`}
            target="_blank"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            <ExternalLinkIcon className="h-3.5 w-3.5" />
            <span>Preview</span>
          </Link>
          <button
            onClick={() => setShowQR(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700"
          >
            <QrCodeIcon className="h-3.5 w-3.5" />
            <span>Generate QR</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
          <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Master-Detail Split Layout */}
      <div className="grid gap-5 md:grid-cols-[260px_1fr] md:items-start">
        <aside className="rounded-xl border border-neutral-200 bg-white p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              Categories ({cats.length})
            </h2>
            <div className="flex gap-2 text-[11px] font-semibold sm:hidden">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <VegMark veg /> {vegCount}
              </span>
              <span className="inline-flex items-center gap-1 text-rose-700">
                <VegMark veg={false} /> {nonCount}
              </span>
            </div>
          </div>

          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:overflow-visible">
            {cats.length === 0 && (
              <p className="py-2 text-xs text-neutral-400">
                Abhi koi category nahi. Neeche se add karo.
              </p>
            )}
            {cats.map((c) => {
              const count = prods.filter((p) => p.category_id === c.id).length;
              const isActive = activeCat?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveId(c.id)}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold transition ${
                    isActive
                      ? "bg-neutral-900 text-white"
                      : "bg-neutral-50 text-neutral-700 hover:bg-neutral-100 md:bg-transparent"
                  }`}
                >
                  <span className="truncate">
                    {c.emoji} {c.name}
                  </span>
                  <span
                    className={`tabular-nums rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                      isActive ? "bg-white/15 text-white" : "bg-neutral-100 text-neutral-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={addCategory} className="mt-3 flex gap-1.5 border-t border-neutral-100 pt-3">
            <input
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              placeholder="Nayi category..."
              className="h-9 min-w-0 flex-1 rounded-lg border border-neutral-200 px-2.5 text-xs outline-none focus:border-neutral-400"
            />
            <button
              aria-label="Add category"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-600 text-white hover:bg-orange-700"
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </form>
        </aside>

        <section className="space-y-4">
          {!activeCat ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500">
              Add a category from the left to start building your menu.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-neutral-200 bg-white p-3.5">
                <span className="text-xl">{activeCat.emoji}</span>
                <input
                  key={activeCat.id + activeCat.name}
                  defaultValue={activeCat.name}
                  onBlur={(e) =>
                    e.target.value.trim() !== activeCat.name &&
                    renameCategory(activeCat.id, e.target.value)
                  }
                  aria-label="Category name"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-transparent px-2 text-base font-bold text-neutral-900 transition hover:border-neutral-200 focus:border-neutral-400 focus:bg-neutral-50 focus:outline-none"
                />
                <button
                  onClick={() => setShowAddDish((v) => !v)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  {showAddDish ? <XIcon className="h-3.5 w-3.5" /> : <PlusIcon className="h-3.5 w-3.5" />}
                  <span>{showAddDish ? "Close" : "Add dish"}</span>
                </button>
                <button
                  onClick={() => deleteCategory(activeCat.id)}
                  title="Delete category"
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </div>

              {showAddDish && (
                <form
                  onSubmit={addProduct}
                  className="space-y-3 rounded-xl border border-orange-200 bg-orange-50/40 p-4"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-orange-800">
                    New Dish in {activeCat.name}
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-[1fr_130px]">
                    <input
                      value={pName}
                      onChange={(e) => setPName(e.target.value)}
                      placeholder="Product ka naam (image apne aap aayegi)"
                      className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-400"
                    />
                    <input
                      type="number"
                      min={0}
                      value={pPrice}
                      onChange={(e) => setPPrice(e.target.value)}
                      placeholder="Price ₹"
                      className="h-10 rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-400"
                    />
                  </div>
                  <input
                    value={pDesc}
                    onChange={(e) => setPDesc(e.target.value)}
                    placeholder="Chhota description (optional)"
                    className="h-10 w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-neutral-400"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPVeg(!pVeg)}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-700"
                    >
                      <VegMark veg={pVeg} />
                      <span>{pVeg ? "Veg" : "Non-veg"}</span>
                    </button>
                    <button className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-neutral-900 px-4 text-xs font-semibold text-white hover:bg-neutral-800">
                      <PlusIcon className="h-3.5 w-3.5" />
                      <span>Save dish</span>
                    </button>
                  </div>
                </form>
              )}

              {catProds.length === 0 ? (
                <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center">
                  <p className="text-sm font-semibold text-neutral-600">
                    Abhi koi product nahi hai.
                  </p>
                  <button
                    onClick={() => setShowAddDish(true)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                    <span>Add first dish</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-neutral-200 overflow-hidden rounded-xl border border-neutral-200 bg-white">
                  {catProds.map((p) => (
                    <div key={p.id} className="flex items-start gap-3.5 p-3.5 sm:items-center">
                      <button
                        onClick={() => setPickerFor(p)}
                        title="Change image"
                        className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-neutral-200 sm:h-20 sm:w-20"
                      >
                        <ProductImage src={p.image_url} alt={p.name} className="h-full w-full" />
                        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/65 py-0.5 text-[10px] font-semibold text-white">
                          <ImageIcon className="h-2.5 w-2.5" /> Edit
                        </span>
                      </button>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <input
                            key={p.id + p.name}
                            defaultValue={p.name}
                            onBlur={(e) =>
                              e.target.value.trim() &&
                              e.target.value.trim() !== p.name &&
                              patchProduct(p.id, { name: e.target.value.trim() })
                            }
                            className="h-9 min-w-[140px] flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 text-sm font-semibold text-neutral-900 outline-none focus:border-neutral-400 focus:bg-white"
                          />
                          <div className="flex h-9 w-24 items-center rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 focus-within:border-neutral-400 focus-within:bg-white">
                            <span className="text-xs font-semibold text-neutral-400">₹</span>
                            <input
                              key={p.id + p.price}
                              type="number"
                              min={0}
                              defaultValue={p.price}
                              onBlur={(e) =>
                                Number(e.target.value) !== p.price &&
                                patchProduct(p.id, { price: Number(e.target.value) || 0 })
                              }
                              className="tabular-nums w-full bg-transparent px-1 text-sm font-semibold text-neutral-900 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => patchProduct(p.id, { is_veg: !p.is_veg })}
                            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                          >
                            <VegMark veg={p.is_veg} /> {p.is_veg ? "Veg" : "Non-veg"}
                          </button>
                          <button
                            onClick={() => patchProduct(p.id, { is_available: !p.is_available })}
                            className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                              p.is_available
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-neutral-200 bg-neutral-100 text-neutral-500"
                            }`}
                          >
                            {p.is_available ? "Available" : "Sold out"}
                          </button>
                          <button
                            onClick={() => deleteProduct(p.id)}
                            className="ml-auto inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Delete</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {showQR && (
        <QRModal slug={restaurant.slug} restaurantName={name} onClose={() => setShowQR(false)} />
      )}
      {pickerFor && (
        <ImagePicker
          key={pickerFor.id}
          initialQuery={pickerFor.name}
          onSelect={(img) => {
            patchProduct(pickerFor.id, { image_url: img });
            setPickerFor(null);
          }}
          onClose={() => setPickerFor(null)}
        />
      )}
    </div>
  );
}
