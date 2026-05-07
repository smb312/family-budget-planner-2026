"use client";
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Account, AccountType, TaxTreatment } from "@/lib/supabase/types";
import { ACCOUNT_TYPES, TAX_TREATMENTS } from "@/lib/constants";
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
import { Checkbox } from "@/components/ui/checkbox";
import { SaveIndicator } from "@/components/layout/save-indicator";
import { toast } from "@/components/ui/toaster";
import { formatMoney } from "@/lib/utils";
import { useAutoSave, type SaveState } from "@/lib/hooks/use-auto-save";

type Props = {
  householdId: string;
  initialAccounts: Account[];
};

export function AccountsClient({ householdId, initialAccounts }: Props) {
  const [accounts, setAccounts] = React.useState<Account[]>(initialAccounts);
  const [adding, setAdding] = React.useState(false);

  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);

  const addAccount = async () => {
    setAdding(true);
    const isFirst = accounts.length === 0;
    const { data, error } = await supabase
      .from("accounts")
      .insert({
        household_id: householdId,
        name: "New account",
        type: "checking",
        tax_treatment: "taxable",
        current_balance: 0,
        expected_annual_return: 0,
        accepts_contributions: false,
        is_primary_cash: isFirst,
        display_order: accounts.length,
      })
      .select("*")
      .single();
    setAdding(false);
    if (error) {
      toast({ title: "Failed to add account", description: error.message, variant: "destructive" });
      return;
    }
    const row = data as Account;
    const normalized: Account = {
      ...row,
      current_balance: Number(row.current_balance),
      expected_annual_return: Number(row.expected_annual_return),
    };
    setAccounts((prev) => [...prev, normalized]);
  };

  const removeAccount = async (id: string) => {
    const prev = accounts;
    setAccounts((s) => s.filter((a) => a.id !== id));
    const { error } = await supabase.from("accounts").delete().eq("id", id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      setAccounts(prev);
    }
  };

  // When the user toggles primary cash on an account, clear it on the others.
  const onPrimaryCashChanged = (id: string) => {
    setAccounts((prev) => prev.map((a) => ({ ...a, is_primary_cash: a.id === id })));
  };

  const total = accounts.reduce((sum, a) => sum + Number(a.current_balance), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Accounts</h1>
          <p className="text-sm text-muted-foreground">
            Total balance: <span className="font-medium text-foreground">{formatMoney(total)}</span>
          </p>
        </div>
        <Button onClick={addAccount} disabled={adding}>
          <Plus className="h-4 w-4" /> Add account
        </Button>
      </div>

      {accounts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No accounts yet. Add your checking, savings, retirement, and brokerage balances.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {accounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              onPrimaryCashChanged={onPrimaryCashChanged}
              onDelete={() => removeAccount(account.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AccountRow({
  account,
  onDelete,
  onPrimaryCashChanged,
}: {
  account: Account;
  onDelete: () => void;
  onPrimaryCashChanged: (id: string) => void;
}) {
  const supabase = React.useMemo(() => createSupabaseBrowserClient(), []);

  const { value, setValue, state } = useAutoSave<Account>(account, {
    onSave: async (next) => {
      const { error } = await supabase
        .from("accounts")
        .update({
          name: next.name,
          type: next.type,
          tax_treatment: next.tax_treatment,
          current_balance: next.current_balance,
          expected_annual_return: next.expected_annual_return,
          accepts_contributions: next.accepts_contributions,
          is_primary_cash: next.is_primary_cash,
        })
        .eq("id", next.id);
      if (error) throw error;
    },
  });

  const set = <K extends keyof Account>(key: K, v: Account[K]) =>
    setValue((prev) => ({ ...prev, [key]: v }));

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 pb-3">
        <CardTitle className="text-base">{value.name || "Untitled account"}</CardTitle>
        <div className="flex items-center gap-3">
          <SaveIndicatorAlias state={state} />
          <Button variant="ghost" size="icon" onClick={onDelete} aria-label="Delete account">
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
          <Label>Type</Label>
          <Select
            value={value.type}
            onValueChange={(v) => set("type", v as AccountType)}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {ACCOUNT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label>Tax treatment</Label>
          <Select
            value={value.tax_treatment}
            onValueChange={(v) => set("tax_treatment", v as TaxTreatment)}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {TAX_TREATMENTS.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label>Current balance ($)</Label>
          <Input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={value.current_balance}
            onChange={(e) => set("current_balance", Number(e.target.value))}
          />
        </div>

        <div className="space-y-1">
          <Label>Expected annual return (%)</Label>
          <Input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={(Number(value.expected_annual_return) * 100).toFixed(2)}
            onChange={(e) => set("expected_annual_return", Number(e.target.value) / 100)}
          />
        </div>

        <div className="flex items-center gap-4 pt-6">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={value.accepts_contributions}
              onChange={(e) => set("accepts_contributions", e.target.checked)}
            />
            Accepts contributions
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={value.is_primary_cash}
              onChange={(e) => {
                const checked = e.target.checked;
                set("is_primary_cash", checked);
                if (checked) onPrimaryCashChanged(value.id);
              }}
            />
            Primary cash
          </label>
        </div>
      </CardContent>
    </Card>
  );
}

// Local alias so we can swap the import path if we move the file.
function SaveIndicatorAlias({ state }: { state: SaveState }) {
  return <SaveIndicator state={state} />;
}
