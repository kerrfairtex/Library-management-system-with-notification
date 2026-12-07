/**
 * Requests for a library account, sent from the public "Request an account"
 * page. Pure (no database), so it is tested directly.
 *
 * There is no self sign-up: a request creates a *pending* account that can't
 * sign in. A librarian checks the person's school ID at the desk and then
 * approves it under User accounts, so only people on campus get access.
 */
import { describePasswordProblem, describePhoneProblem, normalizePhone } from "./staff-rules";
import type { UserRole } from "./types";

/** Only borrower types can be requested. Staff accounts are made by an admin. */
// No teacher: new teaching staff sign up as faculty.
export const REQUESTABLE_ROLES = ["student", "faculty"] as const;
export type RequestableRole = (typeof REQUESTABLE_ROLES)[number];

export function isRequestableRole(value: unknown): value is RequestableRole {
  return typeof value === "string" && (REQUESTABLE_ROLES as readonly string[]).includes(value);
}

/** Per IP address: a few requests an hour is plenty for a real person. */
export const REQUEST_MAX_PER_IP = 5;
export const REQUEST_WINDOW_MS = 60 * 60 * 1000;

export type AccountRequestInput = {
  name: string;
  email: string;
  password: string;
  role: RequestableRole;
  phone: string | null;
  academic: {
    studentId: string | null;
    departmentId: string | null;
    courseId: string | null;
    yearLevel: string | null;
    section: string | null;
  };
};

const text = (value: unknown, max = 200): string => String(value ?? "").trim().slice(0, max);
const optional = (value: unknown, max = 100): string | null => text(value, max) || null;

/**
 * Checks a request body. Returns the cleaned input, or the first problem in
 * plain words. `website` is a hidden field people never fill in; a value in
 * it means a bot, and the caller answers as if the request went through.
 */
export function parseAccountRequest(
  body: Record<string, unknown>
): { ok: true; input: AccountRequestInput } | { ok: false; error: string; bot?: true } {
  if (text(body.website)) return { ok: false, error: "Request not sent.", bot: true };

  const role = body.role;
  if (!isRequestableRole(role)) {
    return { ok: false, error: "Choose whether you are a student or a faculty member." };
  }
  const name = text(body.name, 120);
  if (name.length < 2) return { ok: false, error: "Enter your full name." };
  const email = text(body.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  const studentId = optional(body.studentId, 40);
  if (!studentId) {
    return { ok: false, error: role === "student" ? "Enter your student ID number." : "Enter your employee ID number." };
  }
  const password = String(body.password ?? "");
  const passwordProblem = describePasswordProblem(password);
  if (passwordProblem) return { ok: false, error: passwordProblem };
  if (body.confirmPassword !== undefined && body.confirmPassword !== password) {
    return { ok: false, error: "The two passwords don't match." };
  }
  const phoneProblem = describePhoneProblem(body.phone);
  if (phoneProblem) return { ok: false, error: phoneProblem };

  const isStudent = role === "student";
  return {
    ok: true,
    input: {
      name,
      email,
      password,
      role,
      phone: normalizePhone(body.phone),
      academic: {
        studentId,
        departmentId: optional(body.departmentId),
        courseId: isStudent ? optional(body.courseId) : null,
        yearLevel: isStudent ? optional(body.yearLevel, 20) : null,
        section: isStudent ? optional(body.section, 20) : null,
      },
    },
  };
}

/** The notice librarians see for a new request. */
export function requestNotice(input: { name: string; email: string; role: UserRole; studentId: string | null }) {
  const kind = input.role === "student" ? "student" : input.role === "faculty" ? "faculty member" : "teacher";
  return {
    title: "Account request",
    message:
      `${input.name} (${input.email}) asked for a ${kind} account` +
      (input.studentId ? `, ID number ${input.studentId}` : "") +
      ". Check their school ID at the desk, then approve it in User accounts.",
  };
}
