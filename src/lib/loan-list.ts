/**
 * Small pure helpers for the borrowed-books pages (/loans for the desk,
 * /my-loans for borrowers), tested directly.
 */

/** "Due today", "1 day left", "3 days left", "1 day overdue", "4 days overdue". */
export function dueHint(daysLeft: number): string {
  if (daysLeft === 0) return "Due today";
  const n = Math.abs(daysLeft);
  const days = `${n} day${n === 1 ? "" : "s"}`;
  return daysLeft > 0 ? `${days} left` : `${days} overdue`;
}

export type LoanFilter = "all" | "active" | "overdue" | "returned";

/**
 * The ?filter= value other pages link with. "renew" (from "Extend a due
 * date" on Borrow & return) shows the books still out.
 */
export function loanFilterFromQuery(value: string | null | undefined): LoanFilter {
  switch ((value ?? "").toLowerCase()) {
    case "active":
    case "renew":
      return "active";
    case "overdue":
      return "overdue";
    case "returned":
      return "returned";
    default:
      return "all";
  }
}

/** Case-insensitive match on any of the given texts; blank query matches all. */
export function matchesQuery(query: string, ...texts: (string | null | undefined)[]): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return texts.some((t) => (t ?? "").toLowerCase().includes(q));
}
