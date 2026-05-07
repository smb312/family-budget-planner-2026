export const PROJECTION_START_MONTH = "2026-05-01";
export const PROJECTION_MONTHS = 24;

export const ACCOUNT_TYPES = [
  { value: "checking", label: "Checking" },
  { value: "savings", label: "Savings" },
  { value: "retirement", label: "Retirement" },
  { value: "brokerage", label: "Brokerage" },
  { value: "hsa", label: "HSA" },
  { value: "other", label: "Other" },
] as const;

export const TAX_TREATMENTS = [
  { value: "taxable", label: "Taxable" },
  { value: "tax_deferred", label: "Tax-deferred" },
  { value: "tax_free", label: "Tax-free" },
] as const;
