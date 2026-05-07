import { addMonthsIso, isMonthActive, monthsBetween } from "@/lib/utils/months";
import type { Account } from "@/lib/supabase/types";
import type { ProjectionInputs, ProjectionResult, ProjectedMonth } from "./types";

/** Resolve the default destination account for a given household: explicit
 *  primary cash, else first checking, else first account. Returns id or undefined. */
function defaultCashAccountId(accounts: Account[]): string | undefined {
  return (
    accounts.find((a) => a.is_primary_cash)?.id ??
    accounts.find((a) => a.type === "checking")?.id ??
    accounts[0]?.id
  );
}

export function computeProjection(inputs: ProjectionInputs): ProjectionResult {
  const { accounts, income, expenses, overrides, events, startMonth, months } = inputs;

  // Live ledger of account balances we'll mutate per month.
  const balances: Record<string, number> = {};
  for (const a of accounts) balances[a.id] = Number(a.current_balance);

  const cashFallback = defaultCashAccountId(accounts);

  // Index overrides by (target_type, target_id, month) for O(1) lookup.
  const overrideKey = (type: string, id: string, month: string) =>
    `${type}:${id}:${month}`;
  const overrideMap = new Map<string, number>();
  for (const o of overrides) {
    overrideMap.set(
      overrideKey(o.target_type, o.target_id, o.month),
      Number(o.override_amount)
    );
  }

  const result: ProjectedMonth[] = [];

  for (let i = 0; i < months; i++) {
    const month = addMonthsIso(startMonth, i);
    let monthIncome = 0;
    let monthExpenses = 0;
    let monthContributions = 0;
    let monthMatch = 0;
    let oneTimeIncome = 0;
    let oneTimeExpenses = 0;

    // Recurring income
    for (const src of income) {
      if (!isMonthActive(month, src.start_month, src.end_month)) continue;

      const yearsElapsed = Math.floor(monthsBetween(src.start_month, month) / 12);
      const grown =
        Number(src.monthly_amount) *
        Math.pow(1 + Number(src.annual_growth_pct), yearsElapsed);

      const override = overrideMap.get(overrideKey("income", src.id, month));
      const grossThisMonth = override ?? grown;

      // Take-home model: monthly_amount is already net of taxes and 401k.
      // The contribution does not come out of take-home; it's a separate
      // transfer that flows directly from gross pay to the retirement
      // account, never touching checking.
      const contrib = Number(src.retirement_contribution_amount);
      const match = Number(src.employer_match_amount);

      // Credit deposit account (or fallback cash) with full take-home.
      const depositId = src.deposit_account_id ?? cashFallback;
      if (depositId && balances[depositId] !== undefined) {
        balances[depositId] += grossThisMonth;
      }

      // Credit retirement account if specified (employee + employer)
      if (src.retirement_account_id && balances[src.retirement_account_id] !== undefined) {
        balances[src.retirement_account_id] += contrib + match;
      }

      monthIncome += grossThisMonth;
      monthContributions += contrib;
      monthMatch += match;
    }

    // Recurring expenses
    for (const exp of expenses) {
      if (!isMonthActive(month, exp.start_month, exp.end_month)) continue;
      const override = overrideMap.get(overrideKey("expense", exp.id, month));
      const amount = override ?? Number(exp.monthly_amount);

      const debitId = exp.debit_account_id ?? cashFallback;
      if (debitId && balances[debitId] !== undefined) {
        balances[debitId] -= amount;
      }
      monthExpenses += amount;
    }

    // One-time events
    for (const ev of events) {
      if (ev.month !== month) continue;
      const acctId = ev.account_id ?? cashFallback;
      const amount = Number(ev.amount);
      if (ev.kind === "income") {
        if (acctId && balances[acctId] !== undefined) balances[acctId] += amount;
        oneTimeIncome += amount;
      } else {
        if (acctId && balances[acctId] !== undefined) balances[acctId] -= amount;
        oneTimeExpenses += amount;
      }
    }

    // Apply monthly compound to each account based on its annual return.
    for (const a of accounts) {
      const monthlyRate = Number(a.expected_annual_return) / 12;
      if (monthlyRate !== 0) balances[a.id] *= 1 + monthlyRate;
    }

    const totalAssets = Object.values(balances).reduce((s, v) => s + v, 0);
    // Net flow into cash accounts. Contributions/match flow into retirement
    // accounts via a separate credit and are tracked separately, so they
    // don't appear here.
    const netCashFlow =
      monthIncome + oneTimeIncome - monthExpenses - oneTimeExpenses;

    result.push({
      month,
      income: monthIncome,
      expenses: monthExpenses,
      contributions: monthContributions,
      employerMatch: monthMatch,
      oneTimeIncome,
      oneTimeExpenses,
      netCashFlow,
      totalAssets,
      byAccount: { ...balances },
    });
  }

  return { months: result };
}
