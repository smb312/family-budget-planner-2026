import { z } from "zod";

export const eventSchema = z.object({
  name: z.string().min(1).max(80),
  kind: z.enum(["income", "expense"]),
  amount: z.number().finite().min(0),
  month: z.string().regex(/^\d{4}-\d{2}-01$/),
  account_id: z.string().uuid().nullable(),
  note: z.string().max(500).nullable(),
});

export type EventInput = z.infer<typeof eventSchema>;
