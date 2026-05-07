import { loadHouseholdContext } from "@/lib/queries/household-context";
import type { Account, IncomeSource } from "@/lib/supabase/types";
import { IncomeClient } from "./income-client";

export const dynamic = "force-dynamic";

export default async function IncomePage() {
  const { supabase, householdId, scenarioId } = await loadHouseholdContext();

  const [{ data: incomeRows }, { data: accountRows }] = await Promise.all([
    supabase
      .from("income_sources")
      .select("*")
      .eq("scenario_id", scenarioId)
      .order("created_at", { ascending: true }),
    supabase
      .from("accounts")
      .select("*")
      .order("display_order", { ascending: true }),
  ]);

  const income: IncomeSource[] = (incomeRows ?? []).map((r: IncomeSource) => ({
    ...r,
    monthly_amount: Number(r.monthly_amount),
    annual_growth_pct: Number(r.annual_growth_pct),
    retirement_contribution_amount: Number(r.retirement_contribution_amount),
    employer_match_amount: Number(r.employer_match_amount),
  }));

  const accounts = (accountRows ?? []) as Account[];

  return (
    <IncomeClient
      householdId={householdId}
      scenarioId={scenarioId}
      initialIncome={income}
      accounts={accounts}
    />
  );
}
