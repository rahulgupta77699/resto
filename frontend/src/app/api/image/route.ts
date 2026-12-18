import { NextRequest, NextResponse } from "next/server";

const UA = { "User-Agent": "MyFoodApp/1.0 (contact: you@example.com)" };
const MAX_IMAGES = 8;

// Wikimedia Commons: no API key needed, real food photos
async function fromCommons(term: string): Promise<string[]> {
  const url =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrsearch: `filetype:bitmap ${term} food`,
      gsrnamespace: "6",
      gsrlimit: "12",
      prop: "imageinfo",
      iiprop: "url",
      iiurlwidth: "500",
    });

  const res = await fetch(url, {
    headers: UA,
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return [];

  const data = await res.json();
  const pages = Object.values(data?.query?.pages ?? {}) as any[];

  return pages
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0)) // relevance order
    .map((p) => p.imageinfo?.[0]?.thumburl as string | undefined)
    .filter((u): u is string => Boolean(u));
}

// TheMealDB: fallback for common dishes
async function fromMealDB(term: string): Promise<string[]> {
  const res = await fetch(
    `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`,
    { next: { revalidate: 86400 }, signal: AbortSignal.timeout(6000) }
  );
  if (!res.ok) return [];

  const data = await res.json();
  return (data.meals ?? [])
    .map((m: any) => m.strMealThumb as string | undefined)
    .filter((u: string | undefined): u is string => Boolean(u));
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json({ images: [] });

  const images: string[] = [];
  const add = (list: string[]) => {
    for (const u of list) if (!images.includes(u)) images.push(u);
  };

  // Full query pehle, phir alag-alag words (e.g. "paneer tikka masala" -> "masala", "tikka", "paneer")
  const words = q.split(/\s+/).filter((w) => w.length > 2).reverse();
  const terms = [...new Set([q, ...words])].slice(0, 3);

  // 1) Wikimedia Commons
  for (const term of terms) {
    try {
      add(await fromCommons(term));
    } catch {
      /* ignore */
    }
    if (images.length >= MAX_IMAGES) break;
  }

  // 2) Fallback: TheMealDB
  if (images.length < 4) {
    for (const term of terms) {
      try {
        add(await fromMealDB(term));
      } catch {
        /* ignore */
      }
      if (images.length >= MAX_IMAGES) break;
    }
  }

  return NextResponse.json({ images: images.slice(0, MAX_IMAGES) });
}