/**
 * Names shown on screen. The old setup scripts named the first accounts
 * "Demo Admin", "Demo Librarian" and "Demo Student", so the greeting read
 * "Good morning, Demo". Any name that starts with "Demo" now shows as the
 * account's role instead. supabase/migrations/20261208_plain_account_names.sql
 * renames the saved rows too. Pure, so it is tested directly.
 */
const LABELS: Record<string, string> = {
  admin: "Admin",
  librarian: "Librarian",
  student: "Student",
  faculty: "Faculty",
  teacher: "Teacher",
  staff: "Staff",
};

export function isPlaceholderName(name: string | null | undefined): boolean {
  return /^\s*demo\b/i.test(name ?? "");
}

/** `name`, unless it is a "Demo …" placeholder: then the role, e.g. "Admin". */
export function plainName(name: string | null | undefined, role: string | null | undefined): string {
  const value = (name ?? "").trim();
  if (!isPlaceholderName(value)) return value;
  return LABELS[(role ?? "").toLowerCase()] ?? (value.replace(/^\s*demo\b\s*/i, "") || "Library user");
}
