import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import OrderHistory from "@/components/OrderHistory";

async function HistoryContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: restaurant } = await supabase
    .from("restaurants")
    .select("id, name")
    .eq("owner_id", user.id)
    .maybeSingle();

  return restaurant ? (
    <OrderHistory restaurantId={restaurant.id} restaurantName={restaurant.name} />
  ) : (
    <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
      Is account ka restaurant nahi mila.
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-10 w-52 rounded-lg bg-stone-200" />
      <div className="h-24 rounded-xl bg-white" />
      <div className="h-44 rounded-xl bg-white" />
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<HistorySkeleton />}>
      <HistoryContent />
    </Suspense>
  );
}
