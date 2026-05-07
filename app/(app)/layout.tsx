import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";

export default async function AuthedLayout({ children }: { children: React.ReactNode }) {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Bootstrap a household for the user on first visit. Idempotent.
  await supabase.rpc("ensure_household");

  return <AppShell email={user.email ?? ""}>{children}</AppShell>;
}
