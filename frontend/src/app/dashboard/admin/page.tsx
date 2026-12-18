import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminPanel from "@/components/AdminPanel";

async function AdminContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: restaurant } = await supabase
    .from("restaurants")
    .select("id, name, slug, table_count")
    .eq("owner_id", user.id)
    .maybeSingle();

  return restaurant ? (
    <AdminPanel restaurant={restaurant} email={user.email ?? ""} />
  ) : (
    <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-600">
      Is account ka restaurant nahi mila.
    </div>
  );
}

function AdminSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-10 w-56 rounded-lg bg-neutral-200" />
      <div className="h-24 rounded-xl bg-white" />
      <div className="h-64 rounded-xl bg-white" />
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminContent />
    </Suspense>
  );
}
