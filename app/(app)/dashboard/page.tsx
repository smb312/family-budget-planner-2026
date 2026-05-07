import { loadHouseholdContext } from "@/lib/queries/household-context";
import type {
  Account,
  ExpenseCategory,
  IncomeSource,
  MonthlyOverride,
  OneTimeEvent,
} from "@/lib/supabase/types";
import { computeProjection } from "@/lib/projections/compute";
import { PROJECTION_MONTHS, PROJECTION_START_MONTH } from "@/lib/constants";
import { formatMoney } from "@/lib/utils";
import { formatMonth } from "@/lib/utils/months";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { supabase, scenarioId } = await loadHouseholdContext();

  const [
    { data: accountRows },
    { data: incomeRows },
    { data: expenseRows },
    { data: overrideRows },
    { data: eventRows },
  ] = await Promise.all([
    supabase.from("accounts").select("*").order("display_order"),
    supabase.from("income_sources").select("*").eq("scenario_id", scenarioId),
    supabase.from("expense_categories").select("*").eq("scenario_id", scenarioId),
    supabase.from("monthly_overrides").select("*").eq("scenario_id", scenarioId),
    supabase.from("one_time_events").select("*").eq("scenario_id", scenarioId),
  ]);

  const accounts = ((accountRows ?? []) as Account[]).map((a) => ({
    ...a,
    current_balance: Number(a.current_balance),
    expected_annual_return: Number(a.expected_annual_return),
  }));
  const income = ((incomeRows ?? []) as IncomeSource[]).map((r) => ({
    ...r,
    monthly_amount: Number(r.monthly_amount),
    annual_growth_pct: Number(r.annual_growth_pct),
    retirement_contribution_amount: Number(r.retirement_contribution_amount),
    employer_match_amount: Number(r.employer_match_amount),
  }));
  const expenses = ((expenseRows ?? []) as ExpenseCategory[]).map((r) => ({
    ...r,
    monthly_amount: Number(r.monthly_amount),
  }));
  const overrides = ((overrideRows ?? []) as MonthlyOverride[]).map((r) => ({
    ...r,
    override_amount: Number(r.override_amount),
  }));
  const events = ((eventRows ?? []) as OneTimeEvent[]).map((r) => ({
    ...r,
    amount: Number(r.amount),
  }));

  const { months } = computeProjection({
    accounts,
    income,
    expenses,
    overrides,
    events,
    startMonth: PROJECTION_START_MONTH,
    months: PROJECTION_MONTHS,
  });

  const startingNetWorth = accounts.reduce((s, a) => s + a.current_balance, 0);
  const endingNetWorth = months.at(-1)?.totalAssets ?? startingNetWorth;
  // Take-home (already net of taxes/401k) + one-time inflows.
  const totalTakeHome = months.reduce((s, m) => s + m.income + m.oneTimeIncome, 0);
  const totalExpenses = months.reduce((s, m) => s + m.expenses + m.oneTimeExpenses, 0);
  const totalContributions = months.reduce((s, m) => s + m.contributions, 0);
  const totalEmployerMatch = months.reduce((s, m) => s + m.employerMatch, 0);
  // Effective inflow includes the 401k that bypassed checking, plus the
  // employer match added on top — i.e., total household productive money in.
  const totalInflow = totalTakeHome + totalContributions + totalEmployerMatch;
  const savingsRate = totalInflow > 0 ? (totalInflow - totalExpenses) / totalInflow : 0;

  const firstMonth = months[0];
  const lastMonth = months.at(-1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          {formatMonth(PROJECTION_START_MONTH)} → {lastMonth ? formatMonth(lastMonth.month) : ""}
          {"  ·  "}
          {PROJECTION_MONTHS} months
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Stat label="Starting net worth" value={formatMoney(startingNetWorth)} />
        <Stat
          label="Projected ending net worth"
          value={formatMoney(endingNetWorth)}
          delta={endingNetWorth - startingNetWorth}
        />
        <Stat
          label="Avg monthly take-home"
          value={formatMoney(totalTakeHome / PROJECTION_MONTHS)}
        />
        <Stat label="Savings rate" value={`${(savingsRate * 100).toFixed(1)}%`} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cash flow snapshot</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <SnapshotRow
            label={firstMonth ? formatMonth(firstMonth.month) : "—"}
            month={firstMonth}
          />
          <SnapshotRow
            label={lastMonth ? formatMonth(lastMonth.month) : "—"}
            month={lastMonth}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">24-month totals</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm md:grid-cols-2 lg:grid-cols-4">
          <Line label="Total take-home" value={formatMoney(totalTakeHome)} />
          <Line label="Total expenses" value={formatMoney(totalExpenses)} />
          <Line
            label="Retirement contributions"
            value={formatMoney(totalContributions + totalEmployerMatch)}
          />
          <Line
            label="Net cash flow"
            value={formatMoney(totalTakeHome - totalExpenses)}
            tone={totalTakeHome - totalExpenses >= 0 ? "positive" : "negative"}
          />
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Charts and the editable monthly grid arrive in Phases 3–4.
      </p>
    </div>
  );
}

function Stat({
  label,
  value,
  delta,
}: {
  label: string;
  value: string;
  delta?: number;
}) {
  return (
    <Card>
      <CardContent className="space-y-1 pt-6">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="text-2xl font-semibold">{value}</div>
        {delta !== undefined && (
          <div
            className={
              delta >= 0
                ? "text-xs text-emerald-600"
                : "text-xs text-destructive"
            }
          >
            {delta >= 0 ? "+" : ""}
            {formatMoney(delta)} over {PROJECTION_MONTHS} months
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SnapshotRow({
  label,
  month,
}: {
  label: string;
  month?: { income: number; expenses: number; netCashFlow: number; totalAssets: number };
}) {
  if (!month) return null;
  return (
    <div className="rounded-md border p-4">
      <div className="text-sm font-medium">{label}</div>
      <div className="mt-2 grid gap-2 text-sm">
        <Line label="Income" value={formatMoney(month.income)} />
        <Line label="Expenses" value={formatMoney(month.expenses)} />
        <Line
          label="Net cash flow"
          value={formatMoney(month.netCashFlow)}
          tone={month.netCashFlow >= 0 ? "positive" : "negative"}
        />
        <Line label="Total assets" value={formatMoney(month.totalAssets)} />
      </div>
    </div>
  );
}

function Line({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "positive" | "negative";
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={
          tone === "positive"
            ? "font-medium text-emerald-600"
            : tone === "negative"
            ? "font-medium text-destructive"
            : "font-medium"
        }
      >
        {value}
      </span>
    </div>
  );
}
