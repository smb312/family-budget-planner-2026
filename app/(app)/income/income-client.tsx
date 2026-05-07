"use client";
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Account, IncomeSource } from "@/lib/supabase/types";
import { PROJECTION_START_MONTH } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SaveIndicator } from "@/components/layout/save-indicator";
import { toast } from "@/components/ui/toaster";
import { useAutoSave } from "@/lib/hooks/use-auto-save";
import { isoToMonthInput, monthInputToIso } from "@/lib/utils/months";
import { formatMoney } from "@/lib/utils";

type Props = {
  householdId: string;
  scenarioId: string;
  initialIncome: IncomeSource[];
  accounts: Account[];
};

export function IncomeClient({ householdId, scenarioId, initialIncome, accounts }: Props) {
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);
  const [items, setItems] = React.useState<IncomeSource[]>(initialIncome);
  const [adding, setAdding] = React.useState(false);

  const cashAccounts = accounts.filter((a) =>
    ["checking", "savings"].includes(a.type)
  );
  const retirementAccounts = accounts.filter((a) => a.accepts_contributions);

  const add = async () => {
    setAdding(true);
    const { data, error } = await supabase
      .from("income_sources")
      .insert({
        household_id: householdId,
        scenario_id: scenarioId,
        name: "New income",
        monthly_amount: 0,
        start_month: PROJECTION_START_MONTH,
        end_month: null,
        annual_growth_pct: 0,
        retirement_contribution_amount: 0,
        employer_match_amount: 0,
        retirement_account_id: retirementAccounts[0]?.id ?? null,
        deposit_account_id: cashAccounts[0]?.id ?? null,
      })
      .select("*")
      .single();
    setAdding(false);
    if (error) {
      toast({ title: "Failed to add", description: error.message, variant: "destructive" });
      return;
    }
    const row = data as IncomeSource;
    setItems((p) => [
      ...p,
      {
        ...row,
        monthly_amount: Number(row.monthly_amount),
        annual_growth_pct: Number(row.annual_growth_pct),
        retirement_contribution_amount: Number(row.retirement_contribution_amount),
        employer_match_amount: Number(row.employer_match_amount),
      },
    ]);
  };

  const remove = async (id: string) => {
    const prev = items;
    setItems((s) => s.filter((x) => x.id !== id));
    const { error } = await supabase.from("income_sources").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      setItems(prev);
    }
  };

  const monthlyTotal = items.reduce((s, i) => s + Number(i.monthly_amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Income</h1>
          <p className="text-sm text-muted-foreground">
            Enter <span className="font-medium text-foreground">take-home pay</span>{" "}
            (after taxes & 401k). Today&apos;s total:{" "}
            <span className="font-medium text-foreground">{formatMoney(monthlyTotal)}</span>/mo
          </p>
        </div>
        <Button onClick={add} disabled={adding}>
          <Plus className="h-4 w-4" /> Add income source
        </Button>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No income sources yet. Add salaries, side income, etc.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {items.map((row) => (
            <IncomeRow
              key={row.id}
              row={row}
              accounts={accounts}
              onDelete={() => remove(row.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function IncomeRow({
  row,
  accounts,
  onDelete,
}: {
  row: IncomeSource;
  accounts: Account[];
  onDelete: () => void;
}) {
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);
  const cashAccounts = accounts.filter((a) =>
    ["checking", "savings"].includes(a.type)
  );
  const retirementAccounts = accounts.filter((a) => a.accepts_contributions);

  const { value, setValue, state } = useAutoSave<IncomeSource>(row, {
    onSave: async (next) => {
      const { error } = await supabase
        .from("income_sources")
        .update({
          name: next.name,
          monthly_amount: next.monthly_amount,
          start_month: next.start_month,
          end_month: next.end_month,
          annual_growth_pct: next.annual_growth_pct,
          retirement_contribution_amount: next.retirement_contribution_amount,
          employer_match_amount: next.employer_match_amount,
          retirement_account_id: next.retirement_account_id,
          deposit_account_id: next.deposit_account_id,
        })
        .eq("id", next.id);
      if (error) throw error;
    },
  });

  const set = <K extends keyof IncomeSource>(key: K, v: IncomeSource[K]) =>
    setValue((prev) => ({ ...prev, [key]: v }));

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-3">
        <CardTitle className="text-base">{value.name || "Untitled"}</CardTitle>
        <div className="flex items-center gap-3">
          <SaveIndicator state={state} />
          <Button variant="ghost" size="icon" onClick={onDelete} aria-label="Delete">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1 lg:col-span-2">
          <Label>Name</Label>
          <Input value={value.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Monthly take-home ($)</Label>
          <Input
            type="number" inputMode="decimal" step="0.01"
            value={value.monthly_amount}
            onChange={(e) => set("monthly_amount", Number(e.target.value))}
          />
          <p className="text-xs text-muted-foreground">
            What lands in checking after tax & 401k withholding.
          </p>
        </div>

        <div className="space-y-1">
          <Label>Start month</Label>
          <Input
            type="month"
            value={isoToMonthInput(value.start_month)}
            onChange={(e) => set("start_month", monthInputToIso(e.target.value))}
          />
        </div>
        <div className="space-y-1">
          <Label>End month (optional)</Label>
          <Input
            type="month"
            value={isoToMonthInput(value.end_month)}
            onChange={(e) =>
              set("end_month", e.target.value ? monthInputToIso(e.target.value) : null)
            }
          />
        </div>
        <div className="space-y-1">
          <Label>Annual growth (%)</Label>
          <Input
            type="number" inputMode="decimal" step="0.1"
            value={(Number(value.annual_growth_pct) * 100).toFixed(2)}
            onChange={(e) => set("annual_growth_pct", Number(e.target.value) / 100)}
          />
        </div>

        <div className="space-y-1">
          <Label>401k contribution ($/mo)</Label>
          <Input
            type="number" inputMode="decimal" step="0.01"
            value={value.retirement_contribution_amount}
            onChange={(e) => set("retirement_contribution_amount", Number(e.target.value))}
          />
          <p className="text-xs text-muted-foreground">
            Pre-tax dollars; flows directly to retirement, not via checking.
          </p>
        </div>
        <div className="space-y-1">
          <Label>Employer match ($/mo)</Label>
          <Input
            type="number" inputMode="decimal" step="0.01"
            value={value.employer_match_amount}
            onChange={(e) => set("employer_match_amount", Number(e.target.value))}
          />
        </div>
        <div className="space-y-1">
          <Label>Retirement account</Label>
          <Select
            value={value.retirement_account_id ?? "__none__"}
            onValueChange={(v) =>
              set("retirement_account_id", v === "__none__" ? null : v)
            }
          >
            <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">None</SelectItem>
              {retirementAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1 md:col-span-2 lg:col-span-3">
          <Label>Deposit account (where the net pay lands)</Label>
          <Select
            value={value.deposit_account_id ?? "__none__"}
            onValueChange={(v) => set("deposit_account_id", v === "__none__" ? null : v)}
          >
            <SelectTrigger><SelectValue placeholder="Primary cash" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Primary cash (default)</SelectItem>
              {cashAccounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
