import { Suspense } from "react";
import PublicMenu from "@/components/PublicMenu";

async function Inner({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PublicMenu slug={slug} />;
}

function MenuFallback() {
  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-xl animate-pulse px-4 py-5 space-y-5">
        <div className="h-7 w-44 rounded bg-neutral-100" />
        <div className="h-9 rounded-lg bg-neutral-100" />
        <div className="space-y-4 pt-2">
          <div className="h-20 rounded-xl bg-neutral-100" />
          <div className="h-20 rounded-xl bg-neutral-100" />
          <div className="h-20 rounded-xl bg-neutral-100" />
        </div>
      </div>
    </div>
  );
}

export default function MenuPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<MenuFallback />}>
      <Inner params={params} />
    </Suspense>
  );
}
