"use client";
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Account, OneTimeEvent } from "@/lib/supabase/types";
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
import { Textarea } from "@/components/ui/textarea";
import { SaveIndicator } from "@/components/layout/save-indicator";
import { toast } from "@/components/ui/toaster";
import { useAutoSave } from "@/lib/hooks/use-auto-save";
import { isoToMonthInput, monthInputToIso, formatMonth } from "@/lib/utils/months";
import { formatMoney } from "@/lib/utils";

type Props = {
  householdId: string;
  scenarioId: string;
  initialEvents: OneTimeEvent[];
  accounts: Account[];
};

export function EventsClient({ householdId, scenarioId, initialEvents, accounts }: Props) {
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);
  const [items, setItems] = React.useState<OneTimeEvent[]>(initialEvents);
  const [adding, setAdding] = React.useState(false);

  const add = async () => {
    setAdding(true);
    const { data, error } = await supabase
      .from("one_time_events")
      .insert({
        household_id: householdId,
        scenario_id: scenarioId,
        name: "New event",
        kind: "expense",
        amount: 0,
        month: PROJECTION_START_MONTH,
        account_id: null,
        note: null,
      })
      .select("*")
      .single();
    setAdding(false);
    if (error) {
      toast({ title: "Failed to add", description: error.message, variant: "destructive" });
      return;
    }
    const row = data as OneTimeEvent;
    setItems((p) => [...p, { ...row, amount: Number(row.amount) }]);
  };

  const remove = async (id: string) => {
    const prev = items;
    setItems((s) => s.filter((x) => x.id !== id));
    const { error } = await supabase.from("one_time_events").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      setItems(prev);
    }
  };

  // Group by month for the calendar-ish display
  const grouped = React.useMemo(() => {
    const sorted = [...items].sort((a, b) => a.month.localeCompare(b.month));
    const map = new Map<string, OneTimeEvent[]>();
    for (const it of sorted) {
      if (!map.has(it.month)) map.set(it.month, []);
      map.get(it.month)!.push(it);
    }
    return Array.from(map.entries());
  }, [items]);

  const totalIn = items.filter((e) => e.kind === "income").reduce((s, e) => s + Number(e.amount), 0);
  const totalOut = items.filter((e) => e.kind === "expense").reduce((s, e) => s + Number(e.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">One-Time Events</h1>
          <p className="text-sm text-muted-foreground">
            Bonuses, vacations, big purchases. Net:{" "}
            <span className="font-medium text-foreground">
              {formatMoney(totalIn - totalOut)}
            </span>{" "}
            ({formatMoney(totalIn)} in / {formatMoney(totalOut)} out)
          </p>
        </div>
        <Button onClick={add} disabled={adding}>
          <Plus className="h-4 w-4" /> Add event
        </Button>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No events yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {grouped.map(([month, rows]) => (
            <div key={month} className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {formatMonth(month)}
              </h2>
              <div className="grid gap-4">
                {rows.map((row) => (
                  <EventRow
                    key={row.id}
                    row={row}
                    accounts={accounts}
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

function EventRow({
  row,
  accounts,
  onDelete,
}: {
  row: OneTimeEvent;
  accounts: Account[];
  onDelete: () => void;
}) {
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);
  const { value, setValue, state } = useAutoSave<OneTimeEvent>(row, {
    onSave: async (next) => {
      const { error } = await supabase
        .from("one_time_events")
        .update({
          name: next.name,
          kind: next.kind,
          amount: next.amount,
          month: next.month,
          account_id: next.account_id,
          note: next.note,
        })
        .eq("id", next.id);
      if (error) throw error;
    },
  });

  const set = <K extends keyof OneTimeEvent>(key: K, v: OneTimeEvent[K]) =>
    setValue((prev) => ({ ...prev, [key]: v }));

  const sign = value.kind === "income" ? "+" : "−";

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-3">
        <CardTitle className="text-base">
          {value.name || "Untitled"}{" "}
          <span
            className={
              value.kind === "income"
                ? "ml-2 text-emerald-600 text-sm"
                : "ml-2 text-destructive text-sm"
            }
          >
            {sign}
            {formatMoney(Number(value.amount))}
          </span>
        </CardTitle>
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
          <Label>Kind</Label>
          <Select
            value={value.kind}
            onValueChange={(v) => set("kind", v as OneTimeEvent["kind"])}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="expense">Expense</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Amount ($)</Label>
          <Input
            type="number" inputMode="decimal" step="0.01"
            value={value.amount}
            onChange={(e) => set("amount", Number(e.target.value))}
          />
        </div>

        <div className="space-y-1">
          <Label>Month</Label>
          <Input
            type="month"
            value={isoToMonthInput(value.month)}
            onChange={(e) => set("month", monthInputToIso(e.target.value))}
          />
        </div>
        <div className="space-y-1 lg:col-span-2">
          <Label>Account</Label>
          <Select
            value={value.account_id ?? "__none__"}
            onValueChange={(v) => set("account_id", v === "__none__" ? null : v)}
          >
            <SelectTrigger><SelectValue placeholder="Primary cash" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Primary cash (default)</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1 md:col-span-2 lg:col-span-3">
          <Label>Note</Label>
          <Textarea
            value={value.note ?? ""}
            onChange={(e) => set("note", e.target.value || null)}
            placeholder="Optional"
          />
        </div>
      </CardContent>
    </Card>
  );
}
