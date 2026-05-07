import { loadHouseholdContext } from "@/lib/queries/household-context";
import type { Account, ExpenseCategory } from "@/lib/supabase/types";
import { ExpensesClient } from "./expenses-client";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const { supabase, householdId, scenarioId } = await loadHouseholdContext();

  const [{ data: rows }, { data: accountRows }] = await Promise.all([
    supabase
      .from("expense_categories")
      .select("*")
      .eq("scenario_id", scenarioId)
      .order("group_label", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("accounts")
      .select("*")
      .order("display_order", { ascending: true }),
  ]);

  const expenses: ExpenseCategory[] = (rows ?? []).map((r: ExpenseCategory) => ({
    ...r,
    monthly_amount: Number(r.monthly_amount),
  }));

  return (
    <ExpensesClient
      householdId={householdId}
      scenarioId={scenarioId}
      initialExpenses={expenses}
      accounts={(accountRows ?? []) as Account[]}
    />
  );
}
