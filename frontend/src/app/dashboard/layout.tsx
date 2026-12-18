import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import DashboardNav from "../../components/Sidebar";

async function NavWithRestaurant() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let restaurantId: string | undefined;
  let restaurantSlug: string | undefined;
  let restaurantName =
    (typeof user?.user_metadata?.restaurant_name === "string" &&
      user.user_metadata.restaurant_name.trim()) ||
    "My Restaurant";

  if (user) {
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("id, name, slug")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (restaurant) {
      restaurantId = restaurant.id;
      restaurantSlug = restaurant.slug;
      if (restaurant.name?.trim()) {
        restaurantName = restaurant.name.trim();
      }
    }
  }

  return (
    <DashboardNav
      restaurantId={restaurantId}
      restaurantName={restaurantName}
      restaurantSlug={restaurantSlug}
      email={user?.email ?? ""}
    />
  );
}

function NavFallback() {
  return <header className="h-14 border-b border-neutral-200 bg-white md:h-16" />;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F9F9F8] text-neutral-900">
      <Suspense fallback={<NavFallback />}>
        <NavWithRestaurant />
      </Suspense>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-24 sm:px-6 sm:py-6 md:pb-10">
        {children}
      </main>
    </div>
  );
}
