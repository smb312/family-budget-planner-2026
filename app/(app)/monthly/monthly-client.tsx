"use client";
import * as React from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  Account,
  ExpenseCategory,
  IncomeSource,
  MonthlyOverride,
  OneTimeEvent,
} from "@/lib/supabase/types";
import { computeProjection } from "@/lib/projections/compute";
import { PROJECTION_MONTHS, PROJECTION_START_MONTH } from "@/lib/constants";
import {
  enumerateMonths,
  formatMonth,
  isMonthActive,
  monthsBetween,
} from "@/lib/utils/months";
import { cn, formatMoney } from "@/lib/utils";
import { SaveIndicator } from "@/components/layout/save-indicator";
import type { SaveState } from "@/lib/hooks/use-auto-save";
import { toast } from "@/components/ui/toaster";

type NoteRow = { household_id: string; scenario_id: string; month: string; note: string };

type Props = {
  householdId: string;
  scenarioId: string;
  income: IncomeSource[];
  expenses: ExpenseCategory[];
  overrides: MonthlyOverride[];
  events: OneTimeEvent[];
  notes: NoteRow[];
  accounts: Account[];
};

type OverrideKey = `${"income" | "expense"}:${string}:${string}`;
const overrideKey = (
  type: "income" | "expense",
  id: string,
  month: string
): OverrideKey => `${type}:${id}:${month}`;

export function MonthlyClient({
  householdId,
  scenarioId,
  income,
  expenses,
  overrides: initialOverrides,
  events,
  notes: initialNotes,
  accounts,
}: Props) {
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);
  const months = React.useMemo(
    () => enumerateMonths(PROJECTION_START_MONTH, PROJECTION_MONTHS),
    []
  );

  // Override state: map keyed by (type:id:month) → row
  const [overrides, setOverrides] = React.useState(() => {
    const m = new Map<OverrideKey, MonthlyOverride>();
    for (const o of initialOverrides) {
      m.set(overrideKey(o.target_type as "income" | "expense", o.target_id, o.month), o);
    }
    return m;
  });

  // Notes state: map keyed by month
  const [notes, setNotes] = React.useState(() => {
    const m = new Map<string, string>();
    for (const n of initialNotes) m.set(n.month, n.note);
    return m;
  });

  // Global save state
  const [pending, setPending] = React.useState(0);
  const [saved, setSaved] = React.useState(false);
  const saveState: SaveState =
    pending > 0 ? "saving" : saved ? "saved" : "idle";

  const runSave = React.useCallback(async (fn: () => Promise<void>) => {
    setPending((c) => c + 1);
    try {
      await fn();
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Save failed";
      toast({ title: "Save failed", description: message, variant: "destructive" });
    } finally {
      setPending((c) => c - 1);
    }
  }, []);

  // Per-cell debouncer keyed by override key
  const cellTimers = React.useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const persistOverride = React.useCallback(
    async (
      type: "income" | "expense",
      id: string,
      month: string,
      amount: number | null
    ) => {
      const key = overrideKey(type, id, month);
      if (amount === null) {
        // Revert: delete override row if any
        const existing = overrides.get(key);
        if (!existing) return;
        const { error } = await supabase
          .from("monthly_overrides")
          .delete()
          .eq("id", existing.id);
        if (error) throw error;
        setOverrides((prev) => {
          const next = new Map(prev);
          next.delete(key);
          return next;
        });
      } else {
        const { data, error } = await supabase
          .from("monthly_overrides")
          .upsert(
            {
              household_id: householdId,
              scenario_id: scenarioId,
              target_type: type,
              target_id: id,
              month,
              override_amount: amount,
            },
            { onConflict: "scenario_id,target_type,target_id,month" }
          )
          .select("*")
          .single();
        if (error) throw error;
        const row = data as MonthlyOverride;
        setOverrides((prev) => {
          const next = new Map(prev);
          next.set(key, { ...row, override_amount: Number(row.override_amount) });
          return next;
        });
      }
    },
    [householdId, scenarioId, supabase, overrides]
  );

  const onCellChange = React.useCallback(
    (
      type: "income" | "expense",
      id: string,
      month: string,
      raw: string,
      defaultValue: number
    ) => {
      const key = overrideKey(type, id, month);

      // Optimistic local state
      const trimmed = raw.trim();
      const parsed = trimmed === "" ? null : Number(trimmed);
      const amount =
        parsed === null || Number.isNaN(parsed) ? null : Math.round(parsed * 100) / 100;

      setOverrides((prev) => {
        const next = new Map(prev);
        if (amount === null) {
          const existing = next.get(key);
          if (existing) next.set(key, { ...existing, override_amount: NaN }); // mark as pending-delete via NaN signal
        } else {
          const existing = next.get(key);
          next.set(
            key,
            existing
              ? { ...existing, override_amount: amount }
              : ({
                  id: `pending-${key}`,
                  household_id: householdId,
                  scenario_id: scenarioId,
                  target_type: type,
                  target_id: id,
                  month,
                  override_amount: amount,
                  note: null,
                  created_at: "",
                  updated_at: "",
                } as MonthlyOverride)
          );
        }
        return next;
      });

      // Debounce DB write
      const existingTimer = cellTimers.current.get(key);
      if (existingTimer) clearTimeout(existingTimer);
      cellTimers.current.set(
        key,
        setTimeout(() => {
          cellTimers.current.delete(key);
          // If user typed exactly the default, no override is needed.
          const finalAmount =
            amount !== null && Math.abs(amount - defaultValue) < 0.005 ? null : amount;
          runSave(() => persistOverride(type, id, month, finalAmount));
        }, 600)
      );
    },
    [householdId, scenarioId, runSave, persistOverride]
  );

  // Notes debouncer
  const noteTimers = React.useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const onNoteChange = React.useCallback(
    (month: string, raw: string) => {
      setNotes((prev) => {
        const next = new Map(prev);
        if (raw === "") next.delete(month);
        else next.set(month, raw);
        return next;
      });
      const existingTimer = noteTimers.current.get(month);
      if (existingTimer) clearTimeout(existingTimer);
      noteTimers.current.set(
        month,
        setTimeout(() => {
          noteTimers.current.delete(month);
          runSave(async () => {
            if (raw === "") {
              const { error } = await supabase
                .from("monthly_notes")
                .delete()
                .eq("scenario_id", scenarioId)
                .eq("month", month);
              if (error) throw error;
            } else {
              const { error } = await supabase.from("monthly_notes").upsert(
                {
                  household_id: householdId,
                  scenario_id: scenarioId,
                  month,
                  note: raw,
                },
                { onConflict: "scenario_id,month" }
              );
              if (error) throw error;
            }
          });
        }, 600)
      );
    },
    [householdId, scenarioId, supabase, runSave]
  );

  // Build the override array for the projection engine, ignoring pending-delete markers
  const overridesForEngine = React.useMemo<MonthlyOverride[]>(
    () =>
      Array.from(overrides.values())
        .filter((o) => !Number.isNaN(o.override_amount))
        .map((o) => ({ ...o })),
    [overrides]
  );

  const projection = React.useMemo(
    () =>
      computeProjection({
        accounts,
        income,
        expenses,
        overrides: overridesForEngine,
        events,
        startMonth: PROJECTION_START_MONTH,
        months: PROJECTION_MONTHS,
      }),
    [accounts, income, expenses, overridesForEngine, events]
  );

  const cellWidth = "min-w-[110px]";
  const stickyLeft = "sticky left-0 z-10 bg-background";

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Monthly View</h1>
          <p className="text-sm text-muted-foreground">
            Click a cell to override that month. Clear the cell to revert.
            Overridden cells are highlighted.
          </p>
        </div>
        <SaveIndicator state={saveState} />
      </div>

      <div className="overflow-x-auto rounded-lg border bg-background">
        <table className="border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-background">
            <tr>
              <th
                className={cn(
                  "border-b border-r px-3 py-2 text-left font-medium min-w-[200px]",
                  stickyLeft,
                  "z-30"
                )}
              >
                Item
              </th>
              {months.map((m) => (
                <th
                  key={m}
                  className={cn(
                    "border-b border-r px-2 py-2 text-center font-medium",
                    cellWidth
                  )}
                >
                  {formatMonth(m, "MMM ''yy")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <SectionRow label="Income" colSpan={1 + months.length} />
            {income.map((row) => (
              <ItemRow
                key={row.id}
                label={row.name}
                months={months}
                getDefault={(m) => incomeDefault(row, m)}
                getOverride={(m) => {
                  const o = overrides.get(overrideKey("income", row.id, m));
                  return o && !Number.isNaN(o.override_amount)
                    ? o.override_amount
                    : null;
                }}
                onChange={(m, raw, def) =>
                  onCellChange("income", row.id, m, raw, def)
                }
                stickyLeft={stickyLeft}
                cellWidth={cellWidth}
              />
            ))}
            <TotalRow
              label="Income subtotal"
              months={months}
              values={projection.months.map((m) => m.income)}
              stickyLeft={stickyLeft}
              cellWidth={cellWidth}
              tone="positive"
            />

            <SectionRow label="Expenses" colSpan={1 + months.length} />
            {expenses.map((row) => (
              <ItemRow
                key={row.id}
                label={`${row.name}${row.group_label ? ` · ${row.group_label}` : ""}`}
                months={months}
                getDefault={(m) => expenseDefault(row, m)}
                getOverride={(m) => {
                  const o = overrides.get(overrideKey("expense", row.id, m));
                  return o && !Number.isNaN(o.override_amount)
                    ? o.override_amount
                    : null;
                }}
                onChange={(m, raw, def) =>
                  onCellChange("expense", row.id, m, raw, def)
                }
                stickyLeft={stickyLeft}
                cellWidth={cellWidth}
              />
            ))}
            <TotalRow
              label="Expenses subtotal"
              months={months}
              values={projection.months.map((m) => m.expenses)}
              stickyLeft={stickyLeft}
              cellWidth={cellWidth}
              tone="negative"
            />

            <SectionRow label="One-time events" colSpan={1 + months.length} />
            <OneTimeRow
              label="One-time net"
              months={months}
              events={events}
              stickyLeft={stickyLeft}
              cellWidth={cellWidth}
            />

            <TotalRow
              label="Net cash flow"
              months={months}
              values={projection.months.map((m) => m.netCashFlow)}
              stickyLeft={stickyLeft}
              cellWidth={cellWidth}
              tone="auto"
              emphasized
            />

            <NotesRow
              months={months}
              notes={notes}
              onChange={onNoteChange}
              stickyLeft={stickyLeft}
              cellWidth={cellWidth}
            />
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --- Helpers ----------------------------------------------------------

function incomeDefault(item: IncomeSource, month: string): number | null {
  if (!isMonthActive(month, item.start_month, item.end_month)) return null;
  const years = Math.floor(monthsBetween(item.start_month, month) / 12);
  return Number(item.monthly_amount) * Math.pow(1 + Number(item.annual_growth_pct), years);
}

function expenseDefault(item: ExpenseCategory, month: string): number | null {
  if (!isMonthActive(month, item.start_month, item.end_month)) return null;
  return Number(item.monthly_amount);
}

// --- Sub-components ---------------------------------------------------

function SectionRow({ label, colSpan }: { label: string; colSpan: number }) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className="bg-muted/40 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
      >
        {label}
      </td>
    </tr>
  );
}

function ItemRow({
  label,
  months,
  getDefault,
  getOverride,
  onChange,
  stickyLeft,
  cellWidth,
}: {
  label: string;
  months: string[];
  getDefault: (m: string) => number | null;
  getOverride: (m: string) => number | null;
  onChange: (month: string, raw: string, defaultValue: number) => void;
  stickyLeft: string;
  cellWidth: string;
}) {
  return (
    <tr className="hover:bg-muted/20">
      <td
        className={cn(
          "border-b border-r px-3 py-1.5 truncate max-w-[240px]",
          stickyLeft
        )}
        title={label}
      >
        {label}
      </td>
      {months.map((m) => {
        const def = getDefault(m);
        const ov = getOverride(m);
        return (
          <Cell
            key={m}
            month={m}
            defaultValue={def}
            override={ov}
            onChange={(raw) => def !== null && onChange(m, raw, def)}
            cellWidth={cellWidth}
          />
        );
      })}
    </tr>
  );
}

function Cell({
  month: _month,
  defaultValue,
  override,
  onChange,
  cellWidth,
}: {
  month: string;
  defaultValue: number | null;
  override: number | null;
  onChange: (raw: string) => void;
  cellWidth: string;
}) {
  if (defaultValue === null) {
    return (
      <td
        className={cn(
          "border-b border-r px-2 py-1.5 text-center text-muted-foreground",
          cellWidth
        )}
      >
        —
      </td>
    );
  }

  const isOverride = override !== null;
  const display = isOverride ? override! : defaultValue;
  const [text, setText] = React.useState<string>(display.toFixed(2));

  // Re-sync local input when external value changes (e.g., growth, override change)
  React.useEffect(() => {
    setText(isOverride ? override!.toFixed(2) : defaultValue.toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultValue, override]);

  return (
    <td
      className={cn(
        "border-b border-r p-0",
        cellWidth,
        isOverride && "bg-amber-100/60 dark:bg-amber-900/30"
      )}
    >
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(e.target.value);
        }}
        onFocus={(e) => e.currentTarget.select()}
        className={cn(
          "h-8 w-full bg-transparent px-2 text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
        )}
        aria-label={`Amount for ${_month}${isOverride ? " (overridden)" : ""}`}
      />
    </td>
  );
}

function TotalRow({
  label,
  months,
  values,
  stickyLeft,
  cellWidth,
  tone,
  emphasized,
}: {
  label: string;
  months: string[];
  values: number[];
  stickyLeft: string;
  cellWidth: string;
  tone?: "positive" | "negative" | "auto";
  emphasized?: boolean;
}) {
  return (
    <tr className={cn(emphasized && "border-t-2")}>
      <td
        className={cn(
          "border-b border-r px-3 py-1.5 font-medium",
          stickyLeft,
          emphasized && "bg-muted/30"
        )}
      >
        {label}
      </td>
      {months.map((m, i) => {
        const v = values[i] ?? 0;
        const colorClass =
          tone === "positive"
            ? "text-emerald-700"
            : tone === "negative"
            ? "text-foreground"
            : tone === "auto"
            ? v >= 0
              ? "text-emerald-700"
              : "text-destructive"
            : "";
        return (
          <td
            key={m}
            className={cn(
              "border-b border-r px-2 py-1.5 text-right font-medium tabular-nums",
              cellWidth,
              colorClass,
              emphasized && "bg-muted/30"
            )}
          >
            {formatMoney(v)}
          </td>
        );
      })}
    </tr>
  );
}

function OneTimeRow({
  label,
  months,
  events,
  stickyLeft,
  cellWidth,
}: {
  label: string;
  months: string[];
  events: OneTimeEvent[];
  stickyLeft: string;
  cellWidth: string;
}) {
  const byMonth = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const e of events) {
      const sign = e.kind === "income" ? 1 : -1;
      map.set(e.month, (map.get(e.month) ?? 0) + sign * Number(e.amount));
    }
    return map;
  }, [events]);

  return (
    <tr>
      <td
        className={cn(
          "border-b border-r px-3 py-1.5 text-xs italic text-muted-foreground",
          stickyLeft
        )}
      >
        {label}
      </td>
      {months.map((m) => {
        const v = byMonth.get(m) ?? 0;
        return (
          <td
            key={m}
            className={cn(
              "border-b border-r px-2 py-1.5 text-right text-xs tabular-nums",
              cellWidth,
              v > 0 && "text-emerald-700",
              v < 0 && "text-destructive",
              v === 0 && "text-muted-foreground"
            )}
            title="Edit on the One-Time Events page"
          >
            {v === 0 ? "—" : formatMoney(v)}
          </td>
        );
      })}
    </tr>
  );
}

function NotesRow({
  months,
  notes,
  onChange,
  stickyLeft,
  cellWidth,
}: {
  months: string[];
  notes: Map<string, string>;
  onChange: (month: string, value: string) => void;
  stickyLeft: string;
  cellWidth: string;
}) {
  return (
    <tr>
      <td
        className={cn(
          "border-r px-3 py-1.5 text-xs font-medium text-muted-foreground",
          stickyLeft
        )}
      >
        Notes
      </td>
      {months.map((m) => (
        <td key={m} className={cn("border-r p-0", cellWidth)}>
          <input
            type="text"
            value={notes.get(m) ?? ""}
            onChange={(e) => onChange(m, e.target.value)}
            placeholder="—"
            className="h-8 w-full bg-transparent px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </td>
      ))}
    </tr>
  );
}
