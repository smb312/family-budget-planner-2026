import { z } from "zod";

export const expenseSchema = z.object({
  name: z.string().min(1).max(80),
  group_label: z.string().min(1).max(40),
  monthly_amount: z.number().finite().min(0),
  start_month: z.string().regex(/^\d{4}-\d{2}-01$/),
  end_month: z.string().regex(/^\d{4}-\d{2}-01$/).nullable(),
  debit_account_id: z.string().uuid().nullable(),
});

export type ExpenseInput = z.infer<typeof expenseSchema>;

export const EXPENSE_GROUPS = [
  "Housing",
  "Food",
  "Childcare",
  "Transportation",
  "Insurance",
  "Healthcare",
  "Utilities",
  "Entertainment",
  "Subscriptions",
  "Travel",
  "Personal",
  "Debt",
  "Other",
] as const;
