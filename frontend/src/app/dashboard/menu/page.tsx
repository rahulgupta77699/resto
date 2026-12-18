import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import MenuEditor from "../../../components/MenuEditor";

async function MenuContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: restaurant } = await supabase
    .from("restaurants")
    .select("id, name, slug")
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!restaurant) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
        Is account ka restaurant nahi mila. SQL ka trigger/insert part check karo.
      </div>
    );
  }

  return <MenuEditor restaurant={restaurant} email={user.email ?? ""} />;
}

function MenuSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-12 w-64 rounded-lg bg-stone-200" />
      <div className="grid gap-5 md:grid-cols-[260px_1fr]">
        <div className="h-72 rounded-xl bg-white" />
        <div className="h-96 rounded-xl bg-white" />
      </div>
    </div>
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={<MenuSkeleton />}>
      <MenuContent />
    </Suspense>
  );
}
