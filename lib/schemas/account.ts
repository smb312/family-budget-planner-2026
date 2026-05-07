import { z } from "zod";

export const accountTypeEnum = z.enum([
  "checking",
  "savings",
  "retirement",
  "brokerage",
  "hsa",
  "other",
]);

export const taxTreatmentEnum = z.enum(["taxable", "tax_deferred", "tax_free"]);

export const accountSchema = z.object({
  name: z.string().min(1, "Required").max(80),
  type: accountTypeEnum,
  tax_treatment: taxTreatmentEnum,
  current_balance: z.number().finite(),
  expected_annual_return: z.number().finite().min(-1).max(1),
  accepts_contributions: z.boolean(),
  is_primary_cash: z.boolean(),
});

export type AccountInput = z.infer<typeof accountSchema>;
