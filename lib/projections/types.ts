import type {
  Account,
  ExpenseCategory,
  IncomeSource,
  MonthlyOverride,
  OneTimeEvent,
} from "@/lib/supabase/types";

export interface ProjectionInputs {
  accounts: Account[];
  income: IncomeSource[];
  expenses: ExpenseCategory[];
  overrides: MonthlyOverride[];
  events: OneTimeEvent[];
  startMonth: string; // 'YYYY-MM-01'
  months: number;
}

export interface ProjectedMonth {
  month: string;
  income: number;            // gross recurring income (before contributions)
  expenses: number;          // recurring expenses
  contributions: number;     // employee retirement transfers
  employerMatch: number;
  oneTimeIncome: number;
  oneTimeExpenses: number;
  netCashFlow: number;       // delta to cash accounts
  totalAssets: number;       // sum of all account balances at month end
  byAccount: Record<string, number>; // account_id → ending balance
}

export interface ProjectionResult {
  months: ProjectedMonth[];
}
