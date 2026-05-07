import { z } from "zod";

export const incomeSchema = z.object({
  name: z.string().min(1).max(80),
  monthly_amount: z.number().finite().min(0),
  start_month: z.string().regex(/^\d{4}-\d{2}-01$/),
  end_month: z.string().regex(/^\d{4}-\d{2}-01$/).nullable(),
  annual_growth_pct: z.number().finite().min(-1).max(1),
  retirement_contribution_amount: z.number().finite().min(0),
  employer_match_amount: z.number().finite().min(0),
  retirement_account_id: z.string().uuid().nullable(),
  deposit_account_id: z.string().uuid().nullable(),
});

export type IncomeInput = z.infer<typeof incomeSchema>;
