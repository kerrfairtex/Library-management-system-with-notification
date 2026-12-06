/**
 * Checks a borrowing rule from System settings before it is saved to
 * circulation_rules. Pure, so it is tested directly. Used by both
 * POST /api/circulation-rules (add) and PATCH /api/circulation-rules/<type>.
 */
import type { CirculationRule, MemberType } from "./types";

export const RULE_MEMBER_TYPES: readonly MemberType[] = ["student", "faculty", "teacher", "staff"];

type Limits = { label: string; min: number; max: number; whole: boolean };
const LIMITS: Record<Exclude<keyof CirculationRule, "id" | "memberType">, Limits> = {
  loanDays: { label: "Days to borrow", min: 1, max: 365, whole: true },
  renewalDays: { label: "Days per extension", min: 0, max: 365, whole: true },
  maxRenewals: { label: "Max extensions", min: 0, max: 20, whole: true },
  maxLoans: { label: "Max books", min: 1, max: 50, whole: true },
  finePerDay: { label: "Fine per day", min: 0, max: 1000, whole: false },
};

export function isRuleMemberType(value: unknown): value is MemberType {
  return typeof value === "string" && (RULE_MEMBER_TYPES as readonly string[]).includes(value);
}

export function parseRuleInput(
  memberType: unknown,
  body: Record<string, unknown>
): { ok: true; rule: Omit<CirculationRule, "id"> } | { ok: false; error: string } {
  if (!isRuleMemberType(memberType)) {
    return { ok: false, error: "Choose an account type: student, faculty, teacher or staff." };
  }
  const values = {} as Record<keyof typeof LIMITS, number>;
  for (const [key, limit] of Object.entries(LIMITS) as [keyof typeof LIMITS, Limits][]) {
    const raw = body[key];
    const n = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
    if (typeof n !== "number" || !Number.isFinite(n)) {
      return { ok: false, error: `Enter a number for ${limit.label}.` };
    }
    if (limit.whole && !Number.isInteger(n)) {
      return { ok: false, error: `${limit.label} must be a whole number.` };
    }
    if (n < limit.min || n > limit.max) {
      return { ok: false, error: `${limit.label} must be between ${limit.min} and ${limit.max}.` };
    }
    values[key] = limit.whole ? n : Math.round(n * 100) / 100;
  }
  return { ok: true, rule: { memberType, ...values } };
}
