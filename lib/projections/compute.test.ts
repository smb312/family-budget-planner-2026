import { describe, expect, it } from "vitest";
import { computeProjection } from "./compute";
import type {
  Account,
  IncomeSource,
  ExpenseCategory,
  MonthlyOverride,
  OneTimeEvent,
} from "@/lib/supabase/types";

const HOUSEHOLD = "h1";
const SCENARIO = "s1";
const START = "2026-05-01";

function account(over: Partial<Account>): Account {
  return {
    id: over.id ?? "a1",
    household_id: HOUSEHOLD,
    name: "Test",
    type: "checking",
    tax_treatment: "taxable",
    current_balance: 0,
    expected_annual_return: 0,
    accepts_contributions: false,
    is_primary_cash: false,
    display_order: 0,
    created_at: "",
    updated_at: "",
    ...over,
  };
}

function income(over: Partial<IncomeSource>): IncomeSource {
  return {
    id: over.id ?? "i1",
    household_id: HOUSEHOLD,
    scenario_id: SCENARIO,
    name: "Salary",
    monthly_amount: 0,
    start_month: START,
    end_month: null,
    annual_growth_pct: 0,
    retirement_contribution_amount: 0,
    employer_match_amount: 0,
    retirement_account_id: null,
    deposit_account_id: null,
    created_at: "",
    updated_at: "",
    ...over,
  };
}

function expense(over: Partial<ExpenseCategory>): ExpenseCategory {
  return {
    id: over.id ?? "e1",
    household_id: HOUSEHOLD,
    scenario_id: SCENARIO,
    name: "Rent",
    group_label: "Housing",
    monthly_amount: 0,
    start_month: START,
    end_month: null,
    debit_account_id: null,
    created_at: "",
    updated_at: "",
    ...over,
  };
}

describe("computeProjection", () => {
  it("returns the requested number of months starting at startMonth", () => {
    const result = computeProjection({
      accounts: [],
      income: [],
      expenses: [],
      overrides: [],
      events: [],
      startMonth: START,
      months: 3,
    });
    expect(result.months.map((m) => m.month)).toEqual([
      "2026-05-01",
      "2026-06-01",
      "2026-07-01",
    ]);
  });

  it("compounds account balance monthly when no flows", () => {
    const a = account({ id: "ck", current_balance: 1000, expected_annual_return: 0.12 });
    const r = computeProjection({
      accounts: [a],
      income: [],
      expenses: [],
      overrides: [],
      events: [],
      startMonth: START,
      months: 1,
    });
    // 12% annual = 1% monthly, so 1000 → 1010
    expect(r.months[0].byAccount["ck"]).toBeCloseTo(1010, 6);
  });

  it("deposits take-home in full and transfers contribution + match to retirement", () => {
    // monthly_amount represents take-home (already net of tax and 401k).
    // The contribution does not come out of take-home; it flows directly
    // from gross pay to retirement.
    const checking = account({ id: "ck", is_primary_cash: true, current_balance: 0 });
    const ret = account({ id: "rt", type: "retirement", accepts_contributions: true });
    const src = income({
      monthly_amount: 5000, // take-home
      retirement_contribution_amount: 1000,
      employer_match_amount: 250,
      deposit_account_id: "ck",
      retirement_account_id: "rt",
    });
    const r = computeProjection({
      accounts: [checking, ret],
      income: [src],
      expenses: [],
      overrides: [],
      events: [],
      startMonth: START,
      months: 1,
    });
    expect(r.months[0].income).toBe(5000);
    expect(r.months[0].contributions).toBe(1000);
    expect(r.months[0].employerMatch).toBe(250);
    // Checking gains the full take-home; retirement gains contrib + match.
    expect(r.months[0].byAccount["ck"]).toBeCloseTo(5000, 6);
    expect(r.months[0].byAccount["rt"]).toBeCloseTo(1250, 6);
  });

  it("grows income annually starting from the source's start_month", () => {
    const ck = account({ id: "ck", is_primary_cash: true });
    const src = income({
      monthly_amount: 1000,
      annual_growth_pct: 0.1,
      deposit_account_id: "ck",
    });
    const r = computeProjection({
      accounts: [ck],
      income: [src],
      expenses: [],
      overrides: [],
      events: [],
      startMonth: START,
      months: 14,
    });
    // First 12 months: 1000. Months 13+ : 1100.
    expect(r.months[0].income).toBe(1000);
    expect(r.months[11].income).toBe(1000);
    expect(r.months[12].income).toBeCloseTo(1100, 6);
    expect(r.months[13].income).toBeCloseTo(1100, 6);
  });

  it("respects start_month and end_month windows", () => {
    const ck = account({ id: "ck", is_primary_cash: true });
    const exp = expense({
      monthly_amount: 200,
      start_month: "2026-06-01",
      end_month: "2026-07-01",
    });
    const r = computeProjection({
      accounts: [ck],
      income: [],
      expenses: [exp],
      overrides: [],
      events: [],
      startMonth: START,
      months: 4,
    });
    expect(r.months[0].expenses).toBe(0); // May
    expect(r.months[1].expenses).toBe(200); // Jun
    expect(r.months[2].expenses).toBe(200); // Jul
    expect(r.months[3].expenses).toBe(0); // Aug
  });

  it("applies a monthly override for the right item and month", () => {
    const ck = account({ id: "ck", is_primary_cash: true });
    const exp = expense({ id: "food", monthly_amount: 800 });
    const ov: MonthlyOverride = {
      id: "o1",
      household_id: HOUSEHOLD,
      scenario_id: SCENARIO,
      target_type: "expense",
      target_id: "food",
      month: "2026-06-01",
      override_amount: 1200,
      note: "Holidays",
      created_at: "",
      updated_at: "",
    };
    const r = computeProjection({
      accounts: [ck],
      income: [],
      expenses: [exp],
      overrides: [ov],
      events: [],
      startMonth: START,
      months: 3,
    });
    expect(r.months[0].expenses).toBe(800);
    expect(r.months[1].expenses).toBe(1200);
    expect(r.months[2].expenses).toBe(800);
  });

  it("routes one-time events to the chosen account or primary-cash fallback", () => {
    const ck = account({ id: "ck", is_primary_cash: true, current_balance: 1000 });
    const sv = account({ id: "sv", type: "savings", current_balance: 0 });
    const eIn: OneTimeEvent = {
      id: "ev1", household_id: HOUSEHOLD, scenario_id: SCENARIO,
      name: "Bonus", kind: "income", amount: 5000,
      month: "2026-05-01", account_id: null, note: null,
      created_at: "", updated_at: "",
    };
    const eOut: OneTimeEvent = {
      id: "ev2", household_id: HOUSEHOLD, scenario_id: SCENARIO,
      name: "Vacation", kind: "expense", amount: 3000,
      month: "2026-06-01", account_id: "sv", note: null,
      created_at: "", updated_at: "",
    };
    const r = computeProjection({
      accounts: [ck, sv],
      income: [],
      expenses: [],
      overrides: [],
      events: [eIn, eOut],
      startMonth: START,
      months: 2,
    });
    expect(r.months[0].byAccount["ck"]).toBeCloseTo(6000, 6);
    expect(r.months[1].byAccount["sv"]).toBeCloseTo(-3000, 6);
    expect(r.months[0].oneTimeIncome).toBe(5000);
    expect(r.months[1].oneTimeExpenses).toBe(3000);
  });

  it("computes totalAssets and netCashFlow correctly", () => {
    const ck = account({ id: "ck", is_primary_cash: true, current_balance: 0 });
    const r = computeProjection({
      accounts: [ck],
      income: [income({ monthly_amount: 5000, deposit_account_id: "ck" })],
      expenses: [expense({ monthly_amount: 3000, debit_account_id: "ck" })],
      overrides: [],
      events: [],
      startMonth: START,
      months: 1,
    });
    expect(r.months[0].netCashFlow).toBe(2000);
    expect(r.months[0].totalAssets).toBeCloseTo(2000, 6);
  });

  it("treats contributions as a separate transfer (does not subtract from take-home)", () => {
    const ck = account({ id: "ck", is_primary_cash: true });
    const rt = account({ id: "rt", type: "retirement", accepts_contributions: true });
    const src = income({
      monthly_amount: 4000,
      retirement_contribution_amount: 1500,
      employer_match_amount: 500,
      deposit_account_id: "ck",
      retirement_account_id: "rt",
    });
    const r = computeProjection({
      accounts: [ck, rt],
      income: [src],
      expenses: [expense({ monthly_amount: 3000, debit_account_id: "ck" })],
      overrides: [],
      events: [],
      startMonth: START,
      months: 1,
    });
    // netCashFlow = take-home - expenses (contributions don't reduce cash)
    expect(r.months[0].netCashFlow).toBe(1000);
    // Cash gains 4000 - 3000 = 1000; retirement gains 1500 + 500 = 2000.
    expect(r.months[0].byAccount["ck"]).toBeCloseTo(1000, 6);
    expect(r.months[0].byAccount["rt"]).toBeCloseTo(2000, 6);
    // Total assets = 1000 + 2000.
    expect(r.months[0].totalAssets).toBeCloseTo(3000, 6);
  });
});
