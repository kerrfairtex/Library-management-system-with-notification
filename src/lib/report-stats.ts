/**
 * Figures for the Reports page (/reports). Pure, so they are tested
 * directly. Dates are compared in the viewer's local time.
 */
import { amountPaid, type FineMoney } from "./fine-money";

export type ReportPeriod = "30d" | "month" | "year" | "all";

export const PERIODS: readonly (readonly [ReportPeriod, string])[] = [
  ["30d", "Last 30 days"],
  ["month", "This month"],
  ["year", "This year"],
  ["all", "All time"],
];

/** Start of the period, or null for all time. */
export function periodStart(period: ReportPeriod, now: Date): Date | null {
  switch (period) {
    case "30d": {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - 29);
      return d;
    }
    case "month":
      return new Date(now.getFullYear(), now.getMonth(), 1);
    case "year":
      return new Date(now.getFullYear(), 0, 1);
    default:
      return null;
  }
}

export function inPeriod(iso: string | null | undefined, start: Date | null): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return false;
  return start === null || t >= start.getTime();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Books borrowed in each of the last `months` calendar months, oldest first. */
export function borrowedPerMonth(
  loans: readonly { borrowedAt: string }[],
  now: Date,
  months = 6
): { key: string; label: string; value: number }[] {
  const rows: { key: string; label: string; value: number }[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    rows.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, value: 0 });
  }
  const index = new Map(rows.map((r, i) => [r.key, i]));
  for (const l of loans) {
    const d = new Date(l.borrowedAt);
    if (!Number.isFinite(d.getTime())) continue;
    const i = index.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (i !== undefined) rows[i].value += 1;
  }
  return rows;
}

/** Highest counts first; ties keep first-seen order. */
export function topCounts<T>(items: readonly T[], keyOf: (item: T) => string | null, limit = 5): { key: string; count: number; first: T }[] {
  const counts = new Map<string, { key: string; count: number; first: T }>();
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    const row = counts.get(key);
    if (row) row.count += 1;
    else counts.set(key, { key, count: 1, first: item });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

/**
 * Fines in the period: paid on fines settled in it, waived in it, and what is
 * still owed now. Part payments carry no date of their own, so a fine's
 * payments count on the day it is settled.
 */
export function finesForPeriod(fines: readonly FineMoney[], start: Date | null) {
  let collected = 0;
  let waived = 0;
  let owed = 0;
  for (const f of fines) {
    owed += Number(f.amountOutstanding) > 0 ? Number(f.amountOutstanding) : 0;
    if (Number(f.amountOutstanding) <= 0 && inPeriod(f.paidAt, start)) collected += amountPaid(f);
    if (inPeriod(f.waivedAt, start)) waived += Number(f.waivedAmount ?? 0);
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { collected: r(collected), waived: r(waived), owed: r(owed) };
}

/**
 * One CSV cell. Quotes when needed, and stops spreadsheet apps from running
 * a cell that starts with = + - @ as a formula.
 */
export function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  // Text only: numbers (e.g. -5) stay numbers.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: readonly string[], rows: readonly (readonly (string | number | null | undefined)[])[]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
