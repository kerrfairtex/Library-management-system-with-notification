/**
 * Patron self-renewal (My loans → Renew). The database is the authority:
 * renew_loan() refuses a loan at its renewal limit or one another member is
 * waiting for (supabase/migrations/20261123_circulation_rules_enforced.sql).
 * This module mirrors those rules so the page can say up front whether a
 * loan can be renewed and why not, and turns a database refusal into a
 * sentence for the patron. Pure, so it is tested directly.
 */

/** Used when the member type has no circulation rule (Koha's defaults). */
export const DEFAULT_RENEWAL_RULE = { renewalDays: 7, maxRenewals: 2 } as const;

export type RenewalRule = { renewalDays: number; maxRenewals: number };

export type RenewalCheck =
  | { canRenew: true; renewalsLeft: number; extraDays: number; reason: null }
  | { canRenew: false; renewalsLeft: number; extraDays: number; reason: string };

export function renewalCheck(input: {
  returned: boolean;
  renewalsCount: number;
  rule: RenewalRule;
  /** Pending holds by OTHER members on this title. */
  waitingHolds: number;
  /** Copies of the title on the shelf right now. */
  availableCopies: number;
  /** Library-wide cap from settings (max_renewal_days). */
  maxRenewalDays: number;
  /** Message from the fine block, or null when fines don't block. */
  fineBlock: string | null;
}): RenewalCheck {
  const max = Math.max(0, input.rule.maxRenewals);
  const used = Math.max(0, input.renewalsCount);
  const renewalsLeft = Math.max(0, max - used);
  const extraDays = Math.max(1, Math.min(input.rule.renewalDays, input.maxRenewalDays));
  const no = (reason: string): RenewalCheck => ({ canRenew: false, renewalsLeft, extraDays, reason });

  if (input.returned) return no("This book has been returned.");
  if (renewalsLeft === 0) {
    return no(
      max === 0
        ? "Your account type can't extend due dates."
        : `You've used all your extensions (${max} of ${max}). Please return it by the due date.`
    );
  }
  if (input.waitingHolds > 0 && input.availableCopies <= 0) {
    return no("Someone else is waiting for this book. Please return it by the due date.");
  }
  if (input.fineBlock) return no(input.fineBlock);
  return { canRenew: true, renewalsLeft, extraDays, reason: null };
}

export function renewalFineBlock(outstanding: number, threshold: number | null): string | null {
  if (threshold === null || !(outstanding >= threshold)) return null;
  return (
    `Can't extend: you owe ₱${outstanding.toFixed(2)} in unpaid fines ` +
    `(limit ₱${threshold.toFixed(2)}). Settle fines at the library desk first.`
  );
}

/**
 * renew_loan() raises plain exceptions. Their database text stays as it is
 * (scripts/verify-loan-guards.sh checks it); each known one is reworded here
 * in the words the app uses. Anything else (a connection error, a bug) gets a
 * safe generic sentence instead of database text.
 */
const KNOWN_REFUSALS: ReadonlyArray<[RegExp, string]> = [
  [/^Renewal limit reached/, "You've used all your extensions for this book. Please return it by the due date."],
  [/^Cannot renew: another member is waiting/, "Someone else has reserved this book, so it can't be extended. Please return it by the due date."],
  [/^Cannot renew a returned loan/, "This book was already returned."],
  [/^Member is inactive/, "Your library membership is inactive (turned off). Please ask at the library desk."],
];

export function renewalErrorForPatron(message: string | null | undefined): string {
  const text = (message ?? "").trim();
  const known = KNOWN_REFUSALS.find(([re]) => re.test(text));
  if (known) return known[1];
  return "The due date wasn't extended. Please try again, or ask at the library desk.";
}
