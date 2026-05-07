import { addMonths, differenceInCalendarMonths, format, parseISO } from "date-fns";

/**
 * Throughout the app, "months" are stored as ISO date strings 'YYYY-MM-01'.
 * <input type="month"> uses 'YYYY-MM' — convert at the boundary.
 */

export function toMonthStart(date: Date): string {
  return format(new Date(date.getFullYear(), date.getMonth(), 1), "yyyy-MM-dd");
}

export function monthInputToIso(value: string): string {
  // 'YYYY-MM' → 'YYYY-MM-01'
  return value ? `${value}-01` : "";
}

export function isoToMonthInput(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 7);
}

export function addMonthsIso(iso: string, n: number): string {
  return format(addMonths(parseISO(iso), n), "yyyy-MM-dd");
}

export function monthsBetween(a: string, b: string): number {
  return differenceInCalendarMonths(parseISO(b), parseISO(a));
}

export function formatMonth(iso: string, fmt = "MMM yyyy"): string {
  return format(parseISO(iso), fmt);
}

export function enumerateMonths(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addMonthsIso(start, i));
}

export function isMonthActive(month: string, start: string, end: string | null): boolean {
  if (monthsBetween(start, month) < 0) return false;
  if (end && monthsBetween(month, end) < 0) return false;
  return true;
}
