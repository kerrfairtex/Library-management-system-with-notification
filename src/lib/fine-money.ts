/**
 * Fine arithmetic shared by the fines page, the fines API and the desk
 * dashboard. Pure, so it is tested directly.
 *
 * A fine can be paid (in parts), waived, or both: ₱50 with ₱20 paid and the
 * rest waived has amountOutstanding 0 and waivedAmount 30. Money collected
 * is what was paid, never what was waived.
 */

export type FineMoney = {
  amount: number;
  amountOutstanding: number;
  waivedAmount?: number | null;
  waivedAt?: string | null;
  paidAt?: string | null;
};

const cents = (n: number) => Math.round(Number(n) * 100) / 100;

/** What the borrower actually paid on this fine. */
export function amountPaid(f: FineMoney): number {
  return Math.max(0, cents(Number(f.amount) - Number(f.amountOutstanding) - Number(f.waivedAmount ?? 0)));
}

export type FineState = "owed" | "part-paid" | "paid" | "waived";

export function fineState(f: FineMoney): FineState {
  if (Number(f.amountOutstanding) > 0) return amountPaid(f) > 0 ? "part-paid" : "owed";
  return Number(f.waivedAmount ?? 0) > 0 || f.waivedAt ? "waived" : "paid";
}

/**
 * Why a payment can't be taken, or null when it can. Amounts are pesos with
 * at most two decimals, more than zero and no more than what is owed.
 */
export function paymentProblem(amount: unknown, outstanding: number): string | null {
  const n = typeof amount === "string" ? Number(amount.trim()) : Number(amount);
  if (amount === null || amount === undefined || amount === "" || !Number.isFinite(n)) return "Enter the amount paid, in pesos.";
  if (n <= 0) return "The amount paid must be more than ₱0.";
  if (Math.abs(cents(n) - n) > 1e-9) return "Use at most two numbers after the dot, like 12.50.";
  if (cents(n) > cents(outstanding)) return `That’s more than the ₱${cents(outstanding).toFixed(2)} still owed.`;
  return null;
}
