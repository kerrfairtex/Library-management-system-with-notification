/**
 * The database's own refusals (RAISE EXCEPTION in supabase/*.sql) are
 * written for developers: "Member already has the maximum of 3 active
 * loans." Their text stays as it is in SQL (scripts check it); each known
 * one is reworded here in the plain words the app uses. Unknown messages
 * pass through unchanged. Pure, so it is tested directly.
 */
const PLAIN: ReadonlyArray<[RegExp, (m: RegExpMatchArray) => string]> = [
  [/^Member already has the maximum of (\d+) active loans/, (m) => `This borrower already has the most books allowed (${m[1]}).`],
  [/^No copies available/, () => "No copies of this book are on the shelf right now."],
  [/^Member is inactive/, () => "This borrower’s account is turned off. Turn it on in Borrowers first, or ask at the library desk."],
  [/^Member not found/, () => "Borrower not found."],
  [/^Loan not found/, () => "We couldn’t find this borrowed book."],
  [/^(Loan already returned|Cannot renew a returned loan)/, () => "This book was already returned."],
  [/^Loan period must be between 1 and (\d+) days/, (m) => `Days to borrow must be from 1 to ${m[1]}.`],
  [/^Extra days must be between 1 and (\d+)/, (m) => `Extra days must be from 1 to ${m[1]}.`],
  [/^Renewal limit reached/, () => "All extensions for this book are used up. It must be returned by the due date."],
  [/^Cannot renew: another member is waiting/, () => "Someone reserved this book, so it can’t be extended. Please return it by the due date."],
  [/^An ID number is required for (\w+) members/, (m) => `An ID number is needed for a ${m[1]} account.`],
  [/^Incomplete student profile: (.+)$/, (m) => `Some student details are missing: ${m[1]}`],
  [/^Linked member is not a student/, () => "This account is not linked to a student borrower."],
  [/^Linked student member profile is missing/, () => "This student has no borrower record yet."],
  [/^User not found/, () => "Account not found."],
  [/^Invalid status/, () => "That status can’t be used."],
  [/^Invalid role/, () => "That role can’t be used."],
];

/** The plain version of a known database message, or null. */
export function plainDbMessage(message: string | null | undefined): string | null {
  const text = (message ?? "").trim();
  for (const [re, say] of PLAIN) {
    const m = text.match(re);
    if (m) return say(m);
  }
  return null;
}

/** A known database message in plain words; anything else unchanged (or the fallback when empty). */
export function plainDbError(message: string | null | undefined, fallback: string): string {
  return plainDbMessage(message) ?? (message?.trim() || fallback);
}
