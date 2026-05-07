import { loadHouseholdContext } from "@/lib/queries/household-context";
import type {
  Account,
  ExpenseCategory,
  IncomeSource,
  MonthlyOverride,
  OneTimeEvent,
} from "@/lib/supabase/types";
import { MonthlyClient } from "./monthly-client";

export const dynamic = "force-dynamic";

export default async function MonthlyPage() {
  const { supabase, householdId, scenarioId } = await loadHouseholdContext();

  const [
    { data: incomeRows },
    { data: expenseRows },
    { data: overrideRows },
    { data: eventRows },
    { data: noteRows },
    { data: accountRows },
  ] = await Promise.all([
    supabase
      .from("income_sources")
      .select("*")
      .eq("scenario_id", scenarioId)
      .order("created_at", { ascending: true }),
    supabase
      .from("expense_categories")
      .select("*")
      .eq("scenario_id", scenarioId)
      .order("group_label", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("monthly_overrides")
      .select("*")
      .eq("scenario_id", scenarioId),
    supabase
      .from("one_time_events")
      .select("*")
      .eq("scenario_id", scenarioId),
    supabase
      .from("monthly_notes")
      .select("*")
      .eq("scenario_id", scenarioId),
    supabase.from("accounts").select("*"),
  ]);

  const income: IncomeSource[] = (incomeRows ?? []).map((r: IncomeSource) => ({
    ...r,
    monthly_amount: Number(r.monthly_amount),
    annual_growth_pct: Number(r.annual_growth_pct),
    retirement_contribution_amount: Number(r.retirement_contribution_amount),
    employer_match_amount: Number(r.employer_match_amount),
  }));
  const expenses: ExpenseCategory[] = (expenseRows ?? []).map((r: ExpenseCategory) => ({
    ...r,
    monthly_amount: Number(r.monthly_amount),
  }));
  const overrides: MonthlyOverride[] = (overrideRows ?? []).map((r: MonthlyOverride) => ({
    ...r,
    override_amount: Number(r.override_amount),
  }));
  const events: OneTimeEvent[] = (eventRows ?? []).map((r: OneTimeEvent) => ({
    ...r,
    amount: Number(r.amount),
  }));

  return (
    <MonthlyClient
      householdId={householdId}
      scenarioId={scenarioId}
      income={income}
      expenses={expenses}
      overrides={overrides}
      events={events}
      notes={
        (noteRows ?? []) as { household_id: string; scenario_id: string; month: string; note: string }[]
      }
      accounts={(accountRows ?? []) as Account[]}
    />
  );
}
