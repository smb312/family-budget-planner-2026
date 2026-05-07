import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AccountsClient } from "./accounts-client";
import type { Account } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const supabase = createSupabaseServerClient();
  const { data: householdId } = await supabase.rpc("ensure_household");

  const { data: accounts } = await supabase
    .from("accounts")
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });

  // Postgres numeric returns as strings from postgrest; coerce for the UI.
  const normalized: Account[] = (accounts ?? []).map((a: Account) => ({
    ...a,
    current_balance: Number(a.current_balance),
    expected_annual_return: Number(a.expected_annual_return),
  }));

  return (
    <AccountsClient
      householdId={householdId as string}
      initialAccounts={normalized}
    />
  );
}
