import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DashboardOrders from "@/components/DashboardOrders";

async function DashboardContent() {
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
    <DashboardOrders restaurantId={restaurant.id} restaurantName={restaurant.name} />
  ) : (
    <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
      Is account ka restaurant nahi mila.
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-10 w-64 rounded-lg bg-stone-200" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-72 rounded-xl bg-white" />
        <div className="h-72 rounded-xl bg-white" />
        <div className="h-72 rounded-xl bg-white" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
