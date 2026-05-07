"use client";
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Account, ExpenseCategory } from "@/lib/supabase/types";
import { PROJECTION_START_MONTH } from "@/lib/constants";
import { EXPENSE_GROUPS } from "@/lib/schemas/expense";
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
  initialExpenses: ExpenseCategory[];
  accounts: Account[];
};

export function ExpensesClient({
  householdId,
  scenarioId,
  initialExpenses,
  accounts,
}: Props) {
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);
  const [items, setItems] = React.useState<ExpenseCategory[]>(initialExpenses);
  const [adding, setAdding] = React.useState(false);

  const cashAccounts = accounts.filter((a) =>
    ["checking", "savings"].includes(a.type)
  );

  const add = async () => {
    setAdding(true);
    const { data, error } = await supabase
      .from("expense_categories")
      .insert({
        household_id: householdId,
        scenario_id: scenarioId,
        name: "New expense",
        group_label: "Other",
        monthly_amount: 0,
        start_month: PROJECTION_START_MONTH,
        end_month: null,
        debit_account_id: null,
      })
      .select("*")
      .single();
    setAdding(false);
    if (error) {
      toast({ title: "Failed to add", description: error.message, variant: "destructive" });
      return;
    }
    const row = data as ExpenseCategory;
    setItems((p) => [...p, { ...row, monthly_amount: Number(row.monthly_amount) }]);
  };

  const remove = async (id: string) => {
    const prev = items;
    setItems((s) => s.filter((x) => x.id !== id));
    const { error } = await supabase.from("expense_categories").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      setItems(prev);
    }
  };

  const monthlyTotal = items.reduce((s, e) => s + Number(e.monthly_amount), 0);

  // Group for display
  const grouped = React.useMemo(() => {
    const map = new Map<string, ExpenseCategory[]>();
    for (const it of items) {
      const k = it.group_label || "Other";
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(it);
    }
    return Array.from(map.entries());
  }, [items]);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Expenses</h1>
          <p className="text-sm text-muted-foreground">
            Recurring monthly expenses. Total:{" "}
            <span className="font-medium text-foreground">{formatMoney(monthlyTotal)}</span>/mo
          </p>
        </div>
        <Button onClick={add} disabled={adding}>
          <Plus className="h-4 w-4" /> Add expense
        </Button>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No expenses yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {grouped.map(([group, rows]) => (
            <div key={group} className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {group}
              </h2>
              <div className="grid gap-4">
                {rows.map((row) => (
                  <ExpenseRow
                    key={row.id}
                    row={row}
                    cashAccounts={cashAccounts}
                    onDelete={() => remove(row.id)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ExpenseRow({
  row,
  cashAccounts,
  onDelete,
}: {
  row: ExpenseCategory;
  cashAccounts: Account[];
  onDelete: () => void;
}) {
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);
  const { value, setValue, state } = useAutoSave<ExpenseCategory>(row, {
    onSave: async (next) => {
      const { error } = await supabase
        .from("expense_categories")
        .update({
          name: next.name,
          group_label: next.group_label,
          monthly_amount: next.monthly_amount,
          start_month: next.start_month,
          end_month: next.end_month,
          debit_account_id: next.debit_account_id,
        })
        .eq("id", next.id);
      if (error) throw error;
    },
  });

  const set = <K extends keyof ExpenseCategory>(key: K, v: ExpenseCategory[K]) =>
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
        <div className="space-y-1">
          <Label>Name</Label>
          <Input value={value.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Category</Label>
          <Select value={value.group_label} onValueChange={(v) => set("group_label", v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {EXPENSE_GROUPS.map((g) => (
                <SelectItem key={g} value={g}>{g}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Monthly amount ($)</Label>
          <Input
            type="number" inputMode="decimal" step="0.01"
            value={value.monthly_amount}
            onChange={(e) => set("monthly_amount", Number(e.target.value))}
          />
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
          <Label>Debit account</Label>
          <Select
            value={value.debit_account_id ?? "__none__"}
            onValueChange={(v) => set("debit_account_id", v === "__none__" ? null : v)}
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
