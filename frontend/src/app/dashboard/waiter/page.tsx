import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import WaiterBoard from "@/components/WaiterBoard";

async function WaiterContent() {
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

  if (!restaurant) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
        Is account ka restaurant nahi mila.
      </div>
    );
  }

  return <WaiterBoard restaurantId={restaurant.id} restaurantName={restaurant.name} />;
}

function WaiterSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-10 w-48 rounded-lg bg-stone-200" />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-white" />
        ))}
      </div>
    </div>
  );
}

export default function WaiterPage() {
  return (
    <Suspense fallback={<WaiterSkeleton />}>
      <WaiterContent />
    </Suspense>
  );
}
