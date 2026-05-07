// Hand-maintained DB types. Regenerate with `supabase gen types typescript` once
// the migrations are applied if you want exact parity.

export type AccountType =
  | "checking"
  | "savings"
  | "retirement"
  | "brokerage"
  | "hsa"
  | "other";

export type TaxTreatment = "taxable" | "tax_deferred" | "tax_free";

export interface Account {
  id: string;
  household_id: string;
  name: string;
  type: AccountType;
  tax_treatment: TaxTreatment;
  current_balance: number;
  expected_annual_return: number;
  accepts_contributions: boolean;
  is_primary_cash: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface IncomeSource {
  id: string;
  household_id: string;
  scenario_id: string;
  name: string;
  monthly_amount: number;
  start_month: string;
  end_month: string | null;
  annual_growth_pct: number;
  retirement_contribution_amount: number;
  employer_match_amount: number;
  retirement_account_id: string | null;
  deposit_account_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseCategory {
  id: string;
  household_id: string;
  scenario_id: string;
  name: string;
  group_label: string;
  monthly_amount: number;
  start_month: string;
  end_month: string | null;
  debit_account_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface MonthlyOverride {
  id: string;
  household_id: string;
  scenario_id: string;
  target_type: "income" | "expense";
  target_id: string;
  month: string;
  override_amount: number;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface OneTimeEvent {
  id: string;
  household_id: string;
  scenario_id: string;
  name: string;
  kind: "income" | "expense";
  amount: number;
  month: string;
  account_id: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface Scenario {
  id: string;
  household_id: string;
  name: string;
  is_default: boolean;
  cloned_from: string | null;
  created_at: string;
  updated_at: string;
}

export interface Household {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

// Minimal Database shape for createBrowserClient/createServerClient generics.
// We pass `any` rows to keep types out of the way; refine later if desired.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Database = any;
