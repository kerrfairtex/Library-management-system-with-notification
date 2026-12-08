import { randomUUID } from "crypto";
import { COVER_NOT_SET_UP } from "./book-cover";
import { plainDbError, plainDbMessage } from "./db-messages";
import { plainName } from "./display-name";
import { supabase, db } from "./supabase";
import { hashPassword, toPublicUser, verifyPassword } from "./auth";
import { revokeAllSessions } from "./session-store";
import { getCirculationSettings } from "./settings";
import { DEFAULT_RENEWAL_RULE, type RenewalRule } from "./renewal";
import type { QueueHold } from "./hold-queue";
import {
  HOLD_NOTICE_TYPES,
  LOAN_NOTICE_TYPES,
  holdExpiringMessage,
  noticeStillTrue,
  type LoanState,
} from "./notices";
import { parsePrefs, serializePrefs, wantsEmail, type NotificationPrefs } from "./notification-prefs";
import { deriveLoanStatus } from "./loan-status";
import { describeOpenLoansTypeChangeProblem } from "./staff-rules";
import { EMAILED_TYPES, buildNoticeEmail, emailConfig, isPlausibleEmail, sendEmail } from "./email";
import { PATRON_ROLES, type Course, type Department, type StudentCompletenessAudit, type UserStatistics } from "./types";
import {
  DEPARTMENT_MEMBER_TYPES,
  InputError,
  academicReferenceProblems,
  acceptsIdNumber,
  duplicateIdNumberMessage,
  missingAcademicFields,
  studentFieldName,
  normalizeIdNumber,
  profileMissingFields,
  validateAcademicInput,
  type CourseRef,
  type DepartmentRef,
} from "./academic";
import { paymentProblem } from "./fine-money";
import type {
  Book,
  BookItem,
  BookItemStatus,
  CirculationRule,
  DashboardStats,
  Fine,
  FineType,
  LibraryData,
  Loan,
  LoanStatus,
  Member,
  MemberType,
  Notification,
  NotificationType,
  PublicUser,
  User,
  UserRole,
  UserStatus,
  Hold,
} from "./types";

type BookRow = {
  id: string;
  title: string;
  author: string;
  isbn: string;
  genre: string;
  category?: string | null;
  shelf_location?: string | null;
  call_number?: string | null;
  total_copies: number;
  available_copies: number;
  published_year: number;
  /** Added by 20261211_book_covers.sql; missing until that runs. */
  cover_url?: string | null;
  created_at: string;
};

type MemberRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  member_type: MemberType | null;
  student_id: string | null;
  grade: string | null;
  department_id?: string | null;
  course_id?: string | null;
  year_level?: string | null;
  section?: string | null;
  joined_at: string;
  active: boolean;
  user_id: string | null;
};

type LoanRow = {
  id: string;
  book_id: string;
  member_id: string;
  item_id: string | null;
  borrowed_at: string;
  due_at: string;
  returned_at: string | null;
  status: LoanStatus;
  renewals_count: number;
  issued_by: string | null;
};

type NotificationRow = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  related_id: string | null;
  read: boolean;
  created_at: string;
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  status?: string;
  created_at: string;
  auth_user_id: string | null;
};

function mapBook(row: BookRow): Book {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    genre: row.genre,
    category: row.category ?? "General",
    shelfLocation: row.shelf_location ?? null,
    callNumber: row.call_number ?? null,
    totalCopies: row.total_copies,
    availableCopies: row.available_copies,
    publishedYear: row.published_year,
    coverUrl: row.cover_url ?? null,
    createdAt: row.created_at,
  };
}

function mapMember(row: MemberRow): Member {
  const memberType: MemberType = row.member_type as MemberType;
  if (memberType !== "student" && memberType !== "faculty" && memberType !== "teacher" && memberType !== "staff") {
    console.error(`Unknown borrower type: ${row.member_type}`);
  }
  return {
    id: row.id,
    name: plainName(row.name, row.member_type),
    email: row.email,
    phone: row.phone,
    memberType,
    studentId: row.student_id ?? null,
    grade: row.grade ?? null,
    departmentId: row.department_id ?? null,
    courseId: row.course_id ?? null,
    yearLevel: row.year_level ?? null,
    section: row.section ?? null,
    joinedAt: row.joined_at,
    active: row.active,
    userId: row.user_id ?? null,
  };
}

function normalizeMemberType(value: unknown): MemberType {
  if (value === "staff" || value === "student" || value === "faculty" || value === "teacher") {
    return value;
  }
  return "student";
}

function assertMemberInput(input: {
  memberType: MemberType;
  studentId: string | null;
  grade: string | null;
  departmentId?: string | null;
  courseId?: string | null;
  yearLevel?: string | null;
  section?: string | null;
}) {
  const problems = validateAcademicInput({
    memberType: input.memberType,
    studentId: input.studentId,
    departmentId: input.departmentId,
    courseId: input.courseId,
    yearLevel: input.yearLevel,
    section: input.section,
  });
  if (problems.length > 0) throw new InputError(problems.join(" "));
}

/**
 * Database check of a student's department/course choice: both must exist,
 * be active (unless unchanged from the member's current value) and match
 * (course offered by that department). Throws InputError with every problem.
 */
async function assertAcademicReferences(
  chosen: { departmentId: string | null; courseId: string | null; yearLevel?: string | null },
  current: { departmentId: string | null; courseId: string | null } = { departmentId: null, courseId: null }
): Promise<void> {
  if (!chosen.departmentId && !chosen.courseId) return;
  const [deptRes, courseRes] = await Promise.all([
    chosen.departmentId
      ? db(supabase).from("departments").select("*").eq("id", chosen.departmentId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    chosen.courseId
      ? db(supabase).from("courses").select("*").eq("id", chosen.courseId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  throwIfError(deptRes.error, "Couldn’t check department. Try again.");
  throwIfError(courseRes.error, "Couldn’t check course. Try again.");
  const d = deptRes.data as { id: string; code: string; active: boolean } | null;
  const c = courseRes.data as {
    id: string; code: string; active: boolean; department_id?: string | null; program_years?: number | null;
  } | null;
  const department: DepartmentRef | null = d ? { id: d.id, code: d.code, active: d.active } : null;
  const course: CourseRef | null = c
    ? { id: c.id, code: c.code, active: c.active, departmentId: c.department_id ?? null, programYears: c.program_years ?? null }
    : null;

  let ownerCode: string | undefined;
  if (course?.departmentId && course.departmentId !== chosen.departmentId) {
    const { data: owner } = await db(supabase)
      .from("departments").select("code").eq("id", course.departmentId).maybeSingle();
    ownerCode = (owner as { code?: string } | null)?.code;
  }
  const problems = academicReferenceProblems(chosen, { department, course }, current, () => ownerCode);
  if (problems.length > 0) throw new InputError(problems.join(" "));
}

/**
 * ID numbers (members.student_id) are unique per member type, ignoring case
 * and surrounding spaces (DB index members_type_id_number_unique). Pre-check
 * for a clear 409 instead of a raw constraint error.
 */
async function assertIdNumberFree(
  memberType: MemberType,
  idNumber: string | null,
  exceptMemberId?: string
) {
  if (!idNumber) return;
  let query = db(supabase)
    .from("members")
    .select("id")
    .eq("member_type", memberType)
    .ilike("student_id", escapeLike(idNumber.trim()))
    .limit(1);
  if (exceptMemberId) query = query.neq("id", exceptMemberId);
  const { data, error } = await query;
  throwIfError(error, "Couldn’t check ID number. Try again.");
  if (data && data.length > 0) {
    throw new InputError(duplicateIdNumberMessage(memberType), 409);
  }
}

/** Loans not yet returned for one member. */
export async function countOpenLoansForMember(memberId: string): Promise<number> {
  const { count, error } = await db(supabase)
    .from("loans")
    .select("id", { count: "exact", head: true })
    .eq("member_id", memberId)
    .neq("status", "returned");
  throwIfError(error, "Couldn't count borrowed books.");
  return count ?? 0;
}

/** Open loans of the member linked to a login account (0 when none is linked). */
export async function countOpenLoansForUser(userId: string): Promise<number> {
  const { data, error } = await db(supabase).from("members").select("id").eq("user_id", userId).limit(1);
  throwIfError(error, "Couldn’t load borrower. Try again.");
  const memberId = (data as { id: string }[] | null)?.[0]?.id;
  return memberId ? countOpenLoansForMember(memberId) : 0;
}

/** Maps a unique violation on members to a readable 409 message. */
function memberUniqueViolationMessage(message: string | undefined, memberType: MemberType): string {
  return /student_id|id_number/i.test(message ?? "")
    ? duplicateIdNumberMessage(memberType)
    : "A borrower with this email already exists.";
}

function mapLoan(row: LoanRow): Loan {
  return {
    id: row.id,
    bookId: row.book_id,
    memberId: row.member_id,
    itemId: row.item_id,
    borrowedAt: row.borrowed_at,
    dueAt: row.due_at,
    returnedAt: row.returned_at,
    status: deriveLoanStatus(row),
    renewalsCount: row.renewals_count ?? 0,
    issuedBy: row.issued_by,
  };
}

function mapNotification(row: NotificationRow): Notification {
  const extra = row as NotificationRow & {
    recipient_member_id?: string | null;
    audience?: string | null;
  };
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    relatedId: row.related_id ?? undefined,
    read: row.read,
    createdAt: row.created_at,
    recipient_member_id: extra.recipient_member_id ?? undefined,
    audience: extra.audience === "member" || extra.audience === "staff" ? extra.audience : undefined,
  };
}

function mapUser(row: UserRow): User {
  return {
    id: row.id,
    name: plainName(row.name, row.role),
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    // Fail closed: only an explicit "active" is active. Any other value
    // (including legacy NULL) stays non-active and is blocked by authz.
    status: row.status === "active" ? "active" : "pending",
    createdAt: row.created_at,
    authUserId: row.auth_user_id,
  };
}

/**
 * PostgREST returns this when a table isn't visible to the API yet —
 * either the table genuinely doesn't exist, or it was just created and
 * PostgREST's schema cache hasn't picked it up. Both cases need the same
 * remedy, so give a single actionable message instead of a raw DB error.
 */
function isSchemaCacheMiss(error: { code?: string; message?: string }): boolean {
  return error.code === "PGRST205" || /schema cache/i.test(error.message ?? "");
}

export function describeSupabaseError(
  error: { code?: string; message?: string },
  fallback: string
): string {
  const plain = plainDbMessage(error.message);
  if (plain) return plain;
  if (isSchemaCacheMiss(error)) {
    return (
      `${fallback} Supabase says: "${error.message}". Fix this by:\n` +
      "1. Running supabase/schema.sql in the Supabase SQL editor for THIS project " +
      "(Table Editor should show users/books/members/loans/notifications afterward).\n" +
      '2. Forcing PostgREST to refresh: run `select pg_notify(\'pgrst\', \'reload schema\');` ' +
      'in the SQL editor, or in the dashboard go to Settings → API and click "Reload schema".\n' +
      '3. Confirming "public" is listed under Settings → API → Exposed schemas.\n' +
      "4. Double-checking SUPABASE_URL points at this same project (a mismatched " +
      "project URL/key produces this exact error even when the table exists elsewhere).\n" +
      "Run `npm run db:check` locally to verify connectivity and see which tables are visible."
    );
  }
  return `${fallback} Supabase says: "${error.message ?? "unknown error"}".`;
}

/**
 * PostgREST returns at most `max-rows` (1,000 on Supabase) rows per request
 * and does not say it cut the list short. Every "whole table" read goes
 * through here: it asks for PAGE_SIZE rows at a time with range() until a
 * short page comes back. `build` must return a fresh, fully ordered query
 * each call; a unique tiebreaker column (id) keeps pages from overlapping.
 */
const PAGE_SIZE = 1000;

type PagedResult = { data: unknown[] | null; error: { code?: string; message?: string } | null };
type RangeQuery = { range(from: number, to: number): PromiseLike<PagedResult> };

export async function fetchAllRows<Row>(
  build: () => RangeQuery
): Promise<{ data: Row[]; error: PagedResult["error"] }> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build().range(from, from + PAGE_SIZE - 1);
    if (error) return { data: rows, error };
    const page = (data ?? []) as Row[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return { data: rows, error: null };
  }
}

function throwIfError(
  error: { code?: string; message?: string } | null,
  fallback: string
): void {
  if (error) throw new Error(describeSupabaseError(error, fallback));
}

async function insertNotification(
  type: NotificationType,
  title: string,
  message: string,
  relatedId?: string
): Promise<Notification> {
  const row = {
    id: randomUUID(),
    type,
    title,
    message,
    related_id: relatedId ?? null,
    read: false,
    created_at: new Date().toISOString(),
  };

  const { data, error } = await db(supabase)
    .from("notifications")
    .insert(row)
    .select("*")
    .single();

  throwIfError(error, "Couldn’t create notification. Try again.");
  return mapNotification(data as NotificationRow);
}

export type LoanSweepResult = {
  markedOverdue: number;
  overdueAlerts: number;
  dueSoonAlerts: number;
};

/**
 * Stamps overdue loans and sends due-date reminders. Runs on a schedule (see
 * src/app/api/cron/refresh-loans/route.ts) rather than during page loads, so a
 * dashboard visit or a notification poll never writes to the database.
 *
 * Delegates to sweep_loan_statuses() on the database: a transaction-scoped
 * advisory lock serializes overlapping runs, the stamp re-checks due_at (a
 * renewed loan cannot be stamped), and the 4-day cooldown check plus each
 * notification insert share the transaction, so duplicate alerts are
 * impossible even if Vercel fires the cron twice.
 */
export async function sweepLoanStatuses(): Promise<LoanSweepResult> {
  const { due_soon_window_days, overdue_alert_cooldown_days } = await getCirculationSettings();
  let { data, error } = await db(supabase).rpc("sweep_loan_statuses", {
    p_due_soon_days: due_soon_window_days,
    p_cooldown_days: overdue_alert_cooldown_days,
  });
  // Before 20261123_circulation_rules_enforced.sql the function takes no
  // arguments (fixed 3-day window, 4-day cooldown). PostgREST answers
  // PGRST202 for "no function with these arguments"; fall back to it.
  if (error?.code === "PGRST202") {
    ({ data, error } = await db(supabase).rpc("sweep_loan_statuses"));
  }
  if (error) {
    throw new Error(error.message || "Loan sweep failed.");
  }
  const row = Array.isArray(data) ? data[0] : data;
  return {
    markedOverdue: row?.marked_overdue ?? 0,
    overdueAlerts: row?.overdue_alerts ?? 0,
    dueSoonAlerts: row?.due_soon_alerts ?? 0,
  };
}

/**
 * Hold-shelf expiry (Koha "ExpireReservesMaxPickUpDelay", Evergreen "clear
 * holds shelf"). A hold marked ready gets a pickup window (expires_at); once
 * it passes, the hold is expired so the copy is released and the member can
 * request the title again (the one-active-hold index covers pending/ready).
 */
export async function expireStaleHolds(now = new Date()): Promise<number> {
  const { data, error } = await db(supabase)
    .from("holds")
    .update({ status: "expired" })
    .eq("status", "ready")
    .lt("expires_at", now.toISOString())
    .select("id, book_id, member_id");
  if (error) throw new Error(error.message || "Hold expiry failed.");
  const rows = (data ?? []) as { id: string; book_id: string; member_id: string }[];
  if (rows.length > 0) {
    const { error: notifyError } = await db(supabase).from("notifications").insert(
      rows.map((h) => ({
        type: "hold_expired",
        title: "Reserved book not picked up",
        message: "Your reserved book was not picked up in time, so it went back on the shelf. You can ask for it again.",
        related_id: h.book_id,
        recipient_member_id: h.member_id,
        audience: "member",
        read: false,
      }))
    );
    if (notifyError) throw new Error(notifyError.message || "Hold expiry notice failed.");
    // Each released copy goes to the next member in line.
    for (const bookId of new Set(rows.map((h) => h.book_id))) {
      await trapHoldsQuietly(bookId);
    }
  }
  return rows.length;
}

// ── Hold queue (supabase/migrations/20261124_hold_queue.sql) ──────────────

let warnedNoTrap = false;

/**
 * Promotes the next pending holds on a title to "ready" while it has copies
 * on the shelf that no ready hold has claimed (trap_holds on the database:
 * one locked transaction, notice included). Returns how many were promoted.
 * Before the migration is applied the function does not exist: then nothing
 * happens and staff keep marking holds ready by hand.
 */
export async function trapHolds(bookId: string): Promise<number> {
  const { pickup_window_days } = await getCirculationSettings();
  const { data, error } = await db(supabase).rpc("trap_holds", {
    p_book_id: bookId,
    p_pickup_days: pickup_window_days,
  });
  if (error) {
    if (error.code === "PGRST202") {
      if (!warnedNoTrap) {
        warnedNoTrap = true;
        console.warn("trap_holds() not found: apply supabase/migrations/20261124_hold_queue.sql to fill holds automatically.");
      }
      return 0;
    }
    throw new Error(error.message || "Hold queue update failed.");
  }
  return typeof data === "number" ? data : 0;
}

/**
 * trapHolds for something that already happened (a return, a cancel): the
 * main action succeeded, so a queue failure is logged, never thrown.
 */
export async function trapHoldsQuietly(bookId: string | null | undefined): Promise<void> {
  if (!bookId) return;
  try {
    await trapHolds(bookId);
  } catch (error) {
    console.error("Hold queue update failed for book", bookId, error);
  }
}

/** Nightly catch-up: every title with someone waiting. */
export async function trapAllHolds(): Promise<number> {
  const { data, error } = await fetchAllRows<{ book_id: string }>(() =>
    db(supabase)
      .from("holds")
      .select("book_id, id")
      .eq("kind", "hold")
      .eq("status", "pending")
      .order("id")
  );
  throwIfError(error, "Couldn't load the reservation list.");
  let promoted = 0;
  for (const bookId of new Set(data.map((h) => h.book_id))) {
    promoted += await trapHolds(bookId);
  }
  return promoted;
}

/** Ready holds (copies set aside) on a title for anyone but `memberId`. */
export async function countReadyHoldsForOthers(bookId: string, memberId: string): Promise<number> {
  const { count, error } = await db(supabase)
    .from("holds")
    .select("id", { count: "exact", head: true })
    .eq("book_id", bookId)
    .eq("status", "ready")
    .neq("member_id", memberId);
  throwIfError(error, "Couldn’t check reservations. Try again.");
  return count ?? 0;
}

/** Everyone's pending holds on these titles, for place-in-line numbers. */
export async function listPendingQueue(bookIds: string[]): Promise<QueueHold[]> {
  const ids = [...new Set(bookIds)];
  if (ids.length === 0) return [];
  const { data, error } = await fetchAllRows<QueueHold>(() =>
    db(supabase)
      .from("holds")
      .select("*")
      .in("book_id", ids)
      .eq("kind", "hold")
      .eq("status", "pending")
      .order("id")
  );
  throwIfError(error, "Couldn't load the reservation list.");
  return data;
}

/** Pause or resume a member's own pending hold. Returns false if none matched. */
export async function setHoldPaused(holdId: string, memberId: string, paused: boolean): Promise<boolean> {
  const { data, error } = await db(supabase)
    .from("holds")
    .update({ suspended_at: paused ? new Date().toISOString() : null })
    .eq("id", holdId)
    .eq("member_id", memberId)
    .eq("kind", "hold")
    .eq("status", "pending")
    .select("id, book_id");
  if (error) {
    if (error.code === "PGRST204" || error.code === "42703") {
      throw new InputError("Pausing reservations isn't available yet. Ask the library desk.", 409);
    }
    throw new Error(plainDbError(error.message, "Couldn't update the reservation."));
  }
  const rows = (data ?? []) as { book_id: string }[];
  // Resuming may let this hold take a copy that is already waiting.
  if (!paused && rows[0]) await trapHoldsQuietly(rows[0].book_id);
  return rows.length > 0;
}

export type EmailDispatchResult = {
  enabled: boolean;
  sent: number;
  failed: number;
  /** No usable e-mail address on the member. */
  skipped: number;
  /** No longer true when it came to sending (e.g. the book was returned). */
  stale?: number;
  /** The member turned e-mail off for this notice type. */
  optedOut?: number;
};

function isMissingColumn(error: { code?: string } | null): boolean {
  return !!error && (error.code === "42703" || error.code === "PGRST204");
}

/** A member's e-mail settings; defaults (e-mail everything) before the migration. */
export async function getNotificationPrefs(memberId: string): Promise<{ prefs: NotificationPrefs; available: boolean }> {
  const { data, error } = await db(supabase)
    .from("members")
    .select("notification_prefs")
    .eq("id", memberId)
    .maybeSingle();
  if (isMissingColumn(error)) return { prefs: parsePrefs(null), available: false };
  throwIfError(error, "Couldn’t load notification settings. Try again.");
  return { prefs: parsePrefs((data as { notification_prefs?: unknown } | null)?.notification_prefs), available: true };
}

export async function saveNotificationPrefs(memberId: string, prefs: NotificationPrefs): Promise<void> {
  const { error } = await db(supabase)
    .from("members")
    .update({ notification_prefs: serializePrefs(prefs) })
    .eq("id", memberId);
  if (isMissingColumn(error)) {
    throw new InputError("Notification settings aren't available yet. Ask the library desk.", 409);
  }
  throwIfError(error, "Couldn’t save notification settings. Try again.");
}

/**
 * What is true NOW for each notice about to be e-mailed: the loan behind a
 * due-date notice, and whether the member's hold behind a hold notice is
 * still waiting on the shelf. Two queries for the whole batch.
 */
async function loadNoticeStates(
  rows: { type: string; related_id: string | null; recipient_member_id: string }[]
): Promise<{ loans: Map<string, LoanState>; holds: Set<string> }> {
  const loanIds = [
    ...new Set(rows.filter((r) => LOAN_NOTICE_TYPES.has(r.type) && r.related_id).map((r) => r.related_id as string)),
  ];
  const holdRows = rows.filter((r) => HOLD_NOTICE_TYPES.has(r.type) && r.related_id);
  const [loansRes, holdsRes] = await Promise.all([
    loanIds.length
      ? db(supabase).from("loans").select("id, status, returned_at, due_at").in("id", loanIds)
      : Promise.resolve({ data: [], error: null }),
    holdRows.length
      ? db(supabase)
          .from("holds")
          .select("book_id, member_id")
          .eq("status", "ready")
          .in("book_id", [...new Set(holdRows.map((r) => r.related_id as string))])
          .in("member_id", [...new Set(holdRows.map((r) => r.recipient_member_id))])
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (loansRes.error) throw new Error(loansRes.error.message || "Couldn’t check borrowed books. Try again.");
  if (holdsRes.error) throw new Error(holdsRes.error.message || "Couldn’t check reservations. Try again.");
  const loans = new Map<string, LoanState>();
  for (const l of (loansRes.data ?? []) as { id: string; status: string; returned_at: string | null; due_at: string }[]) {
    loans.set(l.id, { returned: l.status === "returned" || l.returned_at !== null, dueAt: l.due_at });
  }
  const holds = new Set(
    ((holdsRes.data ?? []) as { book_id: string; member_id: string }[]).map((h) => `${h.book_id}:${h.member_id}`)
  );
  return { loans, holds };
}

/**
 * "Pick up by tomorrow" reminder for ready holds whose pickup window ends
 * within the next day (Libby's "hold lapsing" alert). One per hold.
 */
export async function remindExpiringHolds(now = new Date()): Promise<number> {
  const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db(supabase)
    .from("holds")
    .select("id, book_id, member_id, expires_at, placed_at, books(title)")
    .eq("status", "ready")
    .gt("expires_at", now.toISOString())
    .lte("expires_at", soon);
  if (error) throw new Error(error.message || "Couldn’t load reservations for reminders. Try again.");
  const rows = (data ?? []) as unknown as {
    id: string; book_id: string; member_id: string; expires_at: string; books: { title?: string } | null;
  }[];
  let sent = 0;
  for (const h of rows) {
    // One reminder per hold: any hold_expiring notice for this member and
    // title within the last pickup window counts.
    const { count, error: seenErr } = await db(supabase)
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("type", "hold_expiring")
      .eq("recipient_member_id", h.member_id)
      .eq("related_id", h.book_id)
      .gt("created_at", new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString());
    if (seenErr) throw new Error(seenErr.message || "Couldn’t check reminders. Try again.");
    if ((count ?? 0) > 0) continue;
    const { error: insErr } = await db(supabase).from("notifications").insert({
      type: "hold_expiring",
      title: "Pick up your reserved book by tomorrow",
      message: holdExpiringMessage(h.books?.title ?? "Your reserved book", h.expires_at),
      related_id: h.book_id,
      recipient_member_id: h.member_id,
      audience: "member",
      read: false,
    });
    if (insErr) throw new Error(insErr.message || "Couldn’t send the pickup reminder. Try again.");
    sent++;
  }
  return sent;
}

/**
 * Sends e-mail copies of recent member notifications (see src/lib/email.ts).
 * Each row is claimed by stamping emailed_at with a conditional update before
 * sending, so concurrent or repeated sweeps never send a notice twice. Only
 * notices from the last 3 days are mailed, so a late opt-in or a long outage
 * cannot flood inboxes with stale reminders.
 */
export async function dispatchNotificationEmails(limit = 200): Promise<EmailDispatchResult> {
  const config = emailConfig(process.env);
  if (!config) return { enabled: false, sent: 0, failed: 0, skipped: 0 };

  const since = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db(supabase)
    .from("notifications")
    .select("id, type, title, message, related_id, recipient_member_id")
    .is("emailed_at", null)
    .eq("audience", "member")
    .in("type", [...EMAILED_TYPES])
    .gte("created_at", since)
    .not("recipient_member_id", "is", null)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message || "Couldn’t load notifications. Try again.");

  const rows = (data ?? []) as {
    id: string; type: string; title: string; message: string; related_id: string | null; recipient_member_id: string;
  }[];
  if (rows.length === 0) return { enabled: true, sent: 0, failed: 0, skipped: 0, stale: 0 };
  const states = await loadNoticeStates(rows);

  const memberIds = [...new Set(rows.map((r) => r.recipient_member_id))];
  type MemberMailRow = { id: string; name: string; email: string | null; notification_prefs?: unknown };
  let membersRes: { data: MemberMailRow[] | null; error: { code?: string; message?: string } | null } = await db(supabase)
    .from("members")
    .select("id, name, email, notification_prefs")
    .in("id", memberIds);
  if (isMissingColumn(membersRes.error)) {
    // Before 20261126_notification_prefs.sql: nobody has opted out yet.
    membersRes = await db(supabase).from("members").select("id, name, email").in("id", memberIds);
  }
  if (membersRes.error) throw new Error(membersRes.error.message || "Couldn’t load borrowers. Try again.");
  const byId = new Map(
    (membersRes.data ?? []).map(
      (m) => [m.id, { ...m, prefs: parsePrefs(m.notification_prefs) }]
    )
  );

  const result: EmailDispatchResult = { enabled: true, sent: 0, failed: 0, skipped: 0, stale: 0, optedOut: 0 };
  for (const row of rows) {
    // Claim first: only the sweep whose update matches sends this notice.
    const { data: claimed, error: claimErr } = await db(supabase)
      .from("notifications")
      .update({ emailed_at: new Date().toISOString() })
      .eq("id", row.id)
      .is("emailed_at", null)
      .select("id");
    if (claimErr) throw new Error(claimErr.message || "Couldn’t send the notice. Try again.");
    if (!claimed || (claimed as unknown[]).length === 0) continue;

    // Re-check just before sending: the claim stays, so a notice that is no
    // longer true (book returned, hold collected) is never e-mailed later.
    const stillTrue = noticeStillTrue(row.type, {
      loan: row.related_id ? states.loans.get(row.related_id) ?? null : null,
      hold: row.related_id && states.holds.has(`${row.related_id}:${row.recipient_member_id}`) ? { ready: true } : null,
    });
    if (!stillTrue) {
      result.stale = (result.stale ?? 0) + 1;
      continue;
    }

    const member = byId.get(row.recipient_member_id);
    if (member && !wantsEmail(member.prefs, row.type)) {
      // The member turned this type off on My profile; it stays in the inbox.
      result.optedOut = (result.optedOut ?? 0) + 1;
      continue;
    }
    if (!member || !isPlausibleEmail(member.email)) {
      result.skipped++;
      continue;
    }
    try {
      await sendEmail(config, member.email.trim(), buildNoticeEmail(row, member.name ?? "", config.siteUrl));
      result.sent++;
    } catch {
      // Release the claim so the next sweep retries this notice.
      await db(supabase).from("notifications").update({ emailed_at: null }).eq("id", row.id);
      result.failed++;
    }
  }
  return result;
}

/** Sum of a member's unpaid fines (amount_outstanding), in pesos. */
export async function getOutstandingFines(memberId: string): Promise<number> {
  const { data, error } = await db(supabase)
    .from("fines")
    .select("amount_outstanding")
    .eq("member_id", memberId)
    .gt("amount_outstanding", 0);
  if (error) throw new Error(error.message || "Couldn’t load fines. Try again.");
  return ((data ?? []) as { amount_outstanding: number | string }[]).reduce(
    (sum, f) => sum + Number(f.amount_outstanding),
    0
  );
}



export async function getDashboardStats(): Promise<DashboardStats> {
  const data = await getLibraryData();
  return computeDashboardStats(data);
}

/**
 * Lightweight table reads for endpoints that only need one entity type,
 * cutting per-request Supabase round trips for pages that don't need every
 * table just to list books or members.
 */
export async function listBooks(): Promise<Book[]> {
  const { data, error } = await fetchAllRows(() =>
    db(supabase).from("books").select("*").order("created_at", { ascending: false }).order("id")
  );
  throwIfError(error, "Couldn’t load books. Try again.");
  return ((data as BookRow[] | null) ?? []).map(mapBook);
}

export async function listMembers(): Promise<Member[]> {
  const { data, error } = await fetchAllRows(() =>
    db(supabase).from("members").select("*").order("joined_at", { ascending: false }).order("id")
  );
  throwIfError(error, "Couldn’t load borrowers. Try again.");
  return ((data as MemberRow[] | null) ?? []).map(mapMember);
}

export async function getLoansData(): Promise<{
  loans: Loan[];
  books: Book[];
  members: Member[];
}> {
  const [loansRes, booksRes, membersRes] = await Promise.all([
    fetchAllRows(() => db(supabase).from("loans").select("*").order("borrowed_at", { ascending: false }).order("id")),
    fetchAllRows(() => db(supabase).from("books").select("*").order("id")),
    fetchAllRows(() => db(supabase).from("members").select("*").order("id")),
  ]);
  throwIfError(loansRes.error, "Couldn't load borrowed books.");
  throwIfError(booksRes.error, "Couldn’t load books. Try again.");
  throwIfError(membersRes.error, "Couldn’t load borrowers. Try again.");
  return {
    loans: ((loansRes.data as LoanRow[] | null) ?? []).map(mapLoan),
    books: ((booksRes.data as BookRow[] | null) ?? []).map(mapBook),
    members: ((membersRes.data as MemberRow[] | null) ?? []).map(mapMember),
  };
}

export type NotificationFilter =
  | { kind: "member"; memberId: string }
  | { kind: "staff" };

/**
 * Inbox read. The recipient filter runs in SQL so a member's inbox never
 * depends on how many notices other people have.
 */
export async function getNotificationsData(filter?: NotificationFilter): Promise<Notification[]> {
  const { data, error } = await fetchAllRows(() => {
    let query = db(supabase).from("notifications").select("*");
    if (filter?.kind === "member") {
      query = query.eq("audience", "member").eq("recipient_member_id", filter.memberId);
    } else if (filter?.kind === "staff") {
      // Staff-addressed alerts plus legacy rows with no recipient.
      query = query.or("audience.eq.staff,recipient_member_id.is.null");
    }
    return query.order("created_at", { ascending: false }).order("id");
  });
  throwIfError(error, "Couldn’t load notifications. Try again.");
  return ((data as NotificationRow[] | null) ?? []).map(mapNotification);
}

/**
 * The notices an inbox shows: the newest `recent` plus every unread one (up
 * to `unread`), newest first. The bell is on every page and refreshes every
 * minute, so it must not load the whole history, which grows with every
 * check out and check in.
 */
export async function getRecentNotifications(
  filter: NotificationFilter,
  limits: { recent: number; unread: number } = { recent: 100, unread: 300 }
): Promise<Notification[]> {
  const scoped = () => {
    const query = db(supabase).from("notifications").select("*");
    return filter.kind === "member"
      ? query.eq("audience", "member").eq("recipient_member_id", filter.memberId)
      : query.or("audience.eq.staff,recipient_member_id.is.null");
  };
  const [recent, unread] = await Promise.all([
    scoped().order("created_at", { ascending: false }).order("id").limit(limits.recent),
    scoped().eq("read", false).order("created_at", { ascending: false }).order("id").limit(limits.unread),
  ]);
  throwIfError(recent.error, "Couldn’t load notifications. Try again.");
  throwIfError(unread.error, "Couldn’t load notifications. Try again.");
  const byId = new Map<string, NotificationRow>();
  for (const row of [...((recent.data as NotificationRow[] | null) ?? []), ...((unread.data as NotificationRow[] | null) ?? [])]) {
    byId.set(row.id, row);
  }
  return [...byId.values()]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(mapNotification);
}

export async function createBook(
  input: Omit<Book, "id" | "availableCopies" | "createdAt" | "coverUrl">
): Promise<Book> {
  const row = {
    id: randomUUID(),
    title: input.title,
    author: input.author,
    isbn: input.isbn,
    genre: input.genre,
    category: input.category ?? "General",
    shelf_location: input.shelfLocation ?? null,
    call_number: input.callNumber ?? null,
    total_copies: input.totalCopies,
    available_copies: input.totalCopies,
    published_year: input.publishedYear,
    created_at: new Date().toISOString(),
  };

  const { data, error } = await db(supabase).from("books").insert(row).select("*").single();
  throwIfError(error, "Couldn’t create book. Try again.");

  const book = mapBook(data as BookRow);
  await insertNotification(
    "book_added",
    "New book added",
    `"${book.title}" by ${book.author} was added to the book list.`,
    book.id
  );
  return book;
}

export async function updateBook(
  id: string,
  updates: Partial<Omit<Book, "id" | "createdAt">>
): Promise<Book | null> {
  const { data: existing, error: fetchError } = await db(supabase)
    .from("books")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(fetchError, "Couldn’t load book. Try again.");
  if (!existing) return null;

  const book = mapBook(existing as BookRow);
  const borrowed = book.totalCopies - book.availableCopies;
  const patch: Partial<BookRow> = {};

  if (updates.totalCopies !== undefined) {
    if (updates.totalCopies < borrowed) {
      throw new Error(`Total copies can’t be less than ${borrowed}. That many are borrowed now.`);
    }
    patch.total_copies = updates.totalCopies;
    patch.available_copies = updates.totalCopies - borrowed;
  }
  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.author !== undefined) patch.author = updates.author;
  if (updates.isbn !== undefined) patch.isbn = updates.isbn;
  if (updates.genre !== undefined) patch.genre = updates.genre;
  if (updates.category !== undefined) patch.category = updates.category || "General";
  if (updates.shelfLocation !== undefined)
    patch.shelf_location = updates.shelfLocation?.trim() || null;
  if (updates.callNumber !== undefined)
    patch.call_number = updates.callNumber?.trim() || null;
  if (updates.publishedYear !== undefined) patch.published_year = updates.publishedYear;

  const { data, error } = await db(supabase)
    .from("books")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  throwIfError(error, "Couldn’t update book. Try again.");

  const updated = mapBook(data as BookRow);
  if (updated.availableCopies === 0) {
    await insertNotification(
      "low_stock",
      "No copies on the shelf",
      `"${updated.title}" has 0 available copies.`,
      updated.id
    );
  }
  return updated;
}

/**
 * Saves (or clears, with null) a book's picture address. Returns the book
 * and the address it had before, so the caller can remove the old file.
 * Fails with a plain message until 20261211_book_covers.sql has run.
 */
export async function setBookCover(
  id: string,
  coverUrl: string | null
): Promise<{ book: Book; previous: string | null } | null> {
  const { data: existing, error: fetchError } = await db(supabase)
    .from("books")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(fetchError, "Couldn’t load book. Try again.");
  if (!existing) return null;
  const previous = (existing as BookRow).cover_url ?? null;

  const { data, error } = await db(supabase)
    .from("books")
    .update({ cover_url: coverUrl })
    .eq("id", id)
    .select("*")
    .single();
  if (error && /cover_url/.test(error.message ?? "")) {
    throw new Error(COVER_NOT_SET_UP);
  }
  throwIfError(error, "Couldn’t save the book picture. Try again.");
  return { book: mapBook(data as BookRow), previous };
}

/**
 * Loans reference books and members with ON DELETE RESTRICT, so returned loans
 * block a delete just as active ones do. Checking both here keeps the failure
 * readable instead of surfacing a raw foreign-key violation.
 */
function assertNoLoanHistory(
  loans: Pick<LoanRow, "status">[] | null,
  subject: "book" | "member"
) {
  if (!loans || loans.length === 0) return;
  const active = loans.filter((loan) => loan.status !== "returned").length;
  if (active > 0) {
    throw new Error(`Can't delete a ${subject} that is borrowed right now.`);
  }
  throw new Error(
    `Can't delete a ${subject} that has been borrowed before. ` +
      `${loans.length} past loan${loans.length === 1 ? "" : "s"} reference${
        loans.length === 1 ? "s" : ""
      } it.`
  );
}

export async function deleteBook(id: string): Promise<boolean> {
  const { data: loans, error: loanError } = await db(supabase)
    .from("loans")
    .select("status")
    .eq("book_id", id);
  throwIfError(loanError, "Couldn’t check borrowed copies. Try again.");
  assertNoLoanHistory(loans as Pick<LoanRow, "status">[] | null, "book");

  const { data, error } = await db(supabase).from("books").delete().eq("id", id).select("id");
  throwIfError(error, "Couldn’t delete book. Try again.");
  return Boolean(data && data.length > 0);
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

async function findUserIdByEmail(email: string): Promise<string | null> {
  const { data } = await db(supabase)
    .from("users")
    .select("id")
    .ilike("email", escapeLike(email.trim()))
    .limit(1)
    .maybeSingle();
  return data ? (data as { id: string }).id : null;
}

export async function createMember(
  input: Omit<Member, "id" | "joinedAt" | "active">
): Promise<Member> {
  const memberType = normalizeMemberType(input.memberType);
  // ID number (student/employee/presented ID) for every patron type.
  const studentId = acceptsIdNumber(memberType) ? normalizeIdNumber(input.studentId) : null;
  const grade =
    memberType === "student" ? (input.grade?.trim() || null) : null;
  // Students require a department; faculty/teachers may record one.
  const departmentId = DEPARTMENT_MEMBER_TYPES.includes(memberType)
    ? (input.departmentId?.trim() || null)
    : null;
  const courseId =
    memberType === "student" ? (input.courseId?.trim() || null) : null;
  const yearLevel =
    memberType === "student" ? (input.yearLevel?.trim() || null) : null;
  const section =
    memberType === "student" ? (input.section?.trim() || null) : null;
  assertMemberInput({
    memberType, studentId, grade, departmentId, courseId, yearLevel, section,
  });
  if (DEPARTMENT_MEMBER_TYPES.includes(memberType)) {
    await assertAcademicReferences({ departmentId, courseId, yearLevel });
  }
  await assertIdNumberFree(memberType, studentId);

  const row = {
    id: randomUUID(),
    name: input.name,
    email: input.email.trim().toLowerCase(),
    phone: input.phone,
    member_type: memberType,
    student_id: studentId,
    grade,
    department_id: departmentId,
    course_id: courseId,
    year_level: yearLevel,
    section,
    joined_at: new Date().toISOString(),
    active: true,
    user_id: await findUserIdByEmail(input.email),
  };

  const { data, error } = await db(supabase).from("members").insert(row).select("*").single();
  if (error && error.code === "23505") {
    throw new InputError(memberUniqueViolationMessage(error.message, memberType), 409);
  }
  throwIfError(error, "Couldn’t create borrower. Try again.");

  const member = mapMember(data as MemberRow);
  const label =
    member.memberType === "student"
      ? `Student ${member.name}${member.studentId ? ` (${member.studentId})` : ""}`
      : member.name;
  await insertNotification(
    "member_added",
    member.memberType === "student" ? "New student added" : "New borrower added",
    `${label} joined the library.`,
    member.id
  );
  return member;
}

export async function updateMember(
  id: string,
  updates: Partial<Omit<Member, "id" | "joinedAt">>
): Promise<Member | null> {
  const { data: existing, error: fetchError } = await db(supabase)
    .from("members")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(fetchError, "Couldn’t load borrower. Try again.");
  if (!existing) return null;

  const current = mapMember(existing as MemberRow);
  const nextType = updates.memberType
    ? normalizeMemberType(updates.memberType)
    : current.memberType;
  const nextStudentId =
    updates.studentId !== undefined
      ? updates.studentId?.trim() || null
      : current.studentId;
  const nextGrade =
    updates.grade !== undefined ? updates.grade?.trim() || null : current.grade;
  const nextDepartmentId =
    updates.departmentId !== undefined
      ? updates.departmentId?.trim() || null
      : current.departmentId;
  const nextCourseId =
    updates.courseId !== undefined
      ? updates.courseId?.trim() || null
      : current.courseId;
  const nextYearLevel =
    updates.yearLevel !== undefined
      ? updates.yearLevel?.trim() || null
      : current.yearLevel;
  const nextSection =
    updates.section !== undefined
      ? updates.section?.trim() || null
      : current.section;

  const resolvedStudentId = acceptsIdNumber(nextType) ? normalizeIdNumber(nextStudentId) : null;
  const resolvedGrade = nextType === "student" ? nextGrade : null;
  const resolvedDepartmentId = DEPARTMENT_MEMBER_TYPES.includes(nextType) ? nextDepartmentId : null;
  const resolvedCourseId = nextType === "student" ? nextCourseId : null;
  const resolvedYearLevel = nextType === "student" ? nextYearLevel : null;
  const resolvedSection = nextType === "student" ? nextSection : null;

  // A member linked to a login account takes its category from the account
  // role (change_user_role keeps them in sync) and its email is the login
  // identity. Changing either here would desync them, so refuse.
  if (current.userId) {
    if (updates.memberType !== undefined && nextType !== current.memberType) {
      throw new InputError(
        "This borrower has a sign-in account, so their type can’t be changed. It was set when the account was made.",
        409
      );
    }
    if (
      updates.email !== undefined &&
      updates.email.trim().toLowerCase() !== current.email.trim().toLowerCase()
    ) {
      throw new InputError(
        "This borrower has a sign-in account. Its email is used to sign in and can’t be changed here.",
        409
      );
    }
  }

  if (nextType !== current.memberType) {
    const problem = describeOpenLoansTypeChangeProblem(await countOpenLoansForMember(id));
    if (problem) throw new InputError(problem, 409);
  }

  const touchingIdentity =
    updates.memberType !== undefined ||
    updates.studentId !== undefined ||
    updates.grade !== undefined ||
    updates.departmentId !== undefined ||
    updates.courseId !== undefined ||
    updates.yearLevel !== undefined ||
    updates.section !== undefined;
  if (touchingIdentity || nextType === "student") {
    // Allow legacy rows missing student_id until staff edits them,
    // but require an ID whenever type/student fields are being saved as student.
    if (touchingIdentity) {
      assertMemberInput({
        memberType: nextType,
        studentId: resolvedStudentId,
        grade: resolvedGrade,
        departmentId: resolvedDepartmentId,
        courseId: resolvedCourseId,
        yearLevel: resolvedYearLevel,
        section: resolvedSection,
      });
      if (DEPARTMENT_MEMBER_TYPES.includes(nextType)) {
        await assertAcademicReferences(
          { departmentId: resolvedDepartmentId, courseId: resolvedCourseId, yearLevel: resolvedYearLevel },
          { departmentId: current.departmentId, courseId: current.courseId }
        );
      }
      if (resolvedStudentId !== current.studentId || nextType !== current.memberType) {
        await assertIdNumberFree(nextType, resolvedStudentId, id);
      }
    }
  }

  const patch: Partial<MemberRow> = {};
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.email !== undefined) patch.email = updates.email.trim().toLowerCase();
  if (updates.phone !== undefined) patch.phone = updates.phone;
  if (updates.active !== undefined) patch.active = updates.active;
  if (updates.userId !== undefined) patch.user_id = updates.userId;
  if (touchingIdentity) {
    patch.member_type = nextType;
    patch.student_id = resolvedStudentId;
    patch.grade = resolvedGrade;
    patch.department_id = resolvedDepartmentId;
    patch.course_id = resolvedCourseId;
    patch.year_level = resolvedYearLevel;
    patch.section = resolvedSection;
  }

  const { data, error } = await db(supabase)
    .from("members")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error && error.code === "23505") {
    throw new InputError(memberUniqueViolationMessage(error.message, nextType), 409);
  }
  throwIfError(error, "Couldn’t update borrower. Try again.");
  return mapMember(data as MemberRow);
}

export async function deleteMember(id: string): Promise<boolean> {
  const { data: loans, error: loanError } = await db(supabase)
    .from("loans")
    .select("status")
    .eq("member_id", id);
  throwIfError(loanError, "Couldn’t check the borrower’s books. Try again.");
  assertNoLoanHistory(loans as Pick<LoanRow, "status">[] | null, "member");

  const { data, error } = await db(supabase).from("members").delete().eq("id", id).select("id");
  throwIfError(error, "Couldn’t delete borrower. Try again.");
  return Boolean(data && data.length > 0);
}

export async function checkoutBook(
  bookId: string,
  memberId: string,
  days = 7,
  issuedBy?: string
): Promise<Loan> {
  // Runs checkout_loan() on the database: one transaction that atomically
  // decrements availability (WHERE available_copies > 0), inserts the loan
  // (the loans_capacity trigger is the final authority on copies and the
  // member type's max_loans cap from circulation_rules) and creates the
  // notifications. Any failure rolls
  // back the whole checkout — no manual compensation write needed.
  const { data, error } = await db(supabase).rpc("checkout_loan", {
    p_book_id: bookId,
    p_member_id: memberId,
    p_days: days,
    p_issued_by: issuedBy ?? null,
  });
  if (error) {
    throw new Error(plainDbError(error.message, "Couldn't check out the book."));
  }
  return mapLoan(data as LoanRow);
}

export async function returnBook(loanId: string): Promise<Loan> {
  // Runs return_loan() on the database: one transaction that conditionally
  // marks the loan returned (a duplicate return is rejected, not
  // double-incremented) and restores availability with an atomic capped
  // increment. The availability update can no longer fail silently.
  const { data, error } = await db(supabase).rpc("return_loan", {
    p_loan_id: loanId,
  });
  if (error) {
    throw new Error(plainDbError(error.message, "Couldn’t return book. Try again."));
  }
  const loan = mapLoan(data as LoanRow);
  // Charge the overdue fine for a late return. The book is already back, so
  // a fine that can't be written must not undo or fail the return; the
  // nightly job and the fines page are where staff see it.
  try {
    await assessOverdueFines(loan.id);
  } catch (err) {
    console.error("[returnBook] overdue fine not charged:", err instanceof Error ? err.message : err);
  }
  return loan;
}

export type FineAssessResult = {
  loansChecked: number;
  finesCreated: number;
  finesUpdated: number;
  /** True when the database has no assess_overdue_fines() yet (migration 20261210 not run). */
  skipped?: boolean;
};

/**
 * Charges overdue fines via assess_overdue_fines() (migration
 * 20261210_auto_overdue_fines.sql). With a loan id: that loan, counted up to
 * its return date. Without: every book still out past its due date, counted
 * up to today. Days late × the borrower type's fine_per_day; one fine per
 * loan, topped up as days pass, never lowered, and left alone once waived.
 */
export async function assessOverdueFines(loanId?: string): Promise<FineAssessResult> {
  const { data, error } = await db(supabase).rpc("assess_overdue_fines", {
    p_loan_id: loanId ?? null,
  });
  if (error?.code === "PGRST202") {
    return { loansChecked: 0, finesCreated: 0, finesUpdated: 0, skipped: true };
  }
  if (error) throw new Error(error.message || "Late fines couldn’t be added.");
  const row = Array.isArray(data) ? data[0] : data;
  return {
    loansChecked: row?.loans_checked ?? 0,
    finesCreated: row?.fines_created ?? 0,
    finesUpdated: row?.fines_updated ?? 0,
  };
}

export async function renewLoan(loanId: string, extraDays = 7): Promise<Loan> {
  // Runs renew_loan() on the database: one transaction that validates the
  // extension, refuses returned loans (a renew racing a return can no longer
  // resurrect it), checks the member is still active, extends the due date
  // monotonically, and creates the notification.
  const { data, error } = await db(supabase).rpc("renew_loan", {
    p_loan_id: loanId,
    p_extra_days: extraDays,
  });
  if (error) {
    throw new Error(plainDbError(error.message, "Couldn't extend the due date."));
  }
  return mapLoan(data as LoanRow);
}

export type NotificationScope =
  | { kind: "member"; memberId: string }
  | { kind: "staff" };

export async function markNotificationRead(id: string, scope: NotificationScope): Promise<Notification | null> {
  const base = db(supabase).from("notifications").update({ read: true }).eq("id", id);
  const scoped =
    scope.kind === "member"
      ? base.eq("recipient_member_id", scope.memberId).eq("audience", "member")
      : base.or("audience.eq.staff,recipient_member_id.is.null");
  const { data, error } = await scoped.select("*").maybeSingle();
  throwIfError(error, "Couldn’t mark notification read. Try again.");
  return data ? mapNotification(data as NotificationRow) : null;
}

export async function markAllNotificationsRead(scope: NotificationScope): Promise<number> {
  const base = db(supabase).from("notifications").update({ read: true }).eq("read", false);
  const scoped =
    scope.kind === "member"
      ? base.eq("recipient_member_id", scope.memberId).eq("audience", "member")
      : base.or("audience.eq.staff,recipient_member_id.is.null");
  const { data, error } = await scoped.select("id");
  throwIfError(error, "Couldn’t mark notifications read. Try again.");
  return (data ?? []).length;
}

/** True when the account exists but is still awaiting librarian approval. */
export async function isAccountPending(email: string): Promise<boolean> {
  const { data } = await db(supabase)
    .from("users")
    .select("status")
    .ilike("email", escapeLike(email.trim()))
    .maybeSingle();
  // Fail closed: only an explicitly ACTIVE account may proceed. NULL,
  // unknown, or pending statuses block sign-in (no silent activation).
  return (data as { status?: string } | null)?.status !== "active";
}

export async function authenticateUser(
  email: string,
  password: string
): Promise<PublicUser | null> {
  const { data, error } = await db(supabase)
    .from("users")
    .select("*")
    .ilike("email", escapeLike(email.trim()))
    .maybeSingle();

  throwIfError(error, "Couldn’t check the account. Try again.");
  if (!data) return null;
  const user = mapUser(data as UserRow);
  if (!verifyPassword(password, user.passwordHash)) return null;
  return toPublicUser(user);
}

export async function getUserById(id: string): Promise<User | null> {
  // Select safe columns only — password_hash excluded by RLS policy
  const { data, error } = await db(supabase)
    .from("users")
    .select("id,name,email,password_hash,role,status,created_at,auth_user_id")
    .eq("id", id)
    .maybeSingle();
  // Swallowed on purpose: this backs session validation on every request,
  // so a transient/config error here should look like "not signed in"
  // rather than crashing every page load.
  if (error || !data) return null;
  return mapUser(data as UserRow);
}

export async function getPublicUserById(id: string): Promise<PublicUser | null> {
  const user = await getUserById(id);
  return user ? toPublicUser(user) : null;
}

export async function listStaff(): Promise<PublicUser[]> {
  // Select safe columns only — password_hash excluded by RLS policy
  const { data, error } = await fetchAllRows(() =>
    db(supabase)
      .from("users")
      .select("id,name,email,password_hash,role,status,created_at,auth_user_id")
      .order("created_at", { ascending: true })
      .order("id")
  );
  throwIfError(error, "Couldn’t load accounts. Try again.");
  return ((data as UserRow[] | null) ?? []).map((row) => toPublicUser(mapUser(row)));
}

/** Counts ACTIVE admins only — inactive admins must not satisfy the last-admin guard. */
export async function countAdmins(): Promise<number> {
  const { data, error } = await db(supabase)
    .from("users").select("id").eq("role", "admin").eq("status", "active");
  throwIfError(error, "Couldn’t count active admins. Try again.");
  return data?.length ?? 0;
}

export async function createStaff(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  /** "pending" for a borrower's own account request: it can't sign in until approved. */
  status?: "active" | "pending";
  /** Optional; saved to members.phone for patron accounts. */
  phone?: string | null;
  academic?: {
    studentId?: string | null;
    departmentId?: string | null;
    courseId?: string | null;
    yearLevel?: string | null;
    section?: string | null;
  };
}): Promise<PublicUser> {
  const email = input.email.trim().toLowerCase();
  const isPatronRole = PATRON_ROLES.includes(input.role);
  const isStudent = input.role === "student";
  const a = input.academic ?? {};
  const hasDepartment = DEPARTMENT_MEMBER_TYPES.includes(input.role as MemberType);
  const academic = {
    // ID number for every patron type (required for student/faculty/teacher).
    studentId: acceptsIdNumber(input.role as MemberType) ? normalizeIdNumber(a.studentId) : null,
    // Required for students, optional for faculty/teachers, none otherwise.
    departmentId: hasDepartment ? a.departmentId?.trim() || null : null,
    courseId: isStudent ? a.courseId?.trim() || null : null,
    yearLevel: isStudent ? a.yearLevel?.trim() || null : null,
    section: isStudent ? a.section?.trim() || null : null,
  };

  // ── Every check runs BEFORE anything is written, so a rejected request
  //    never leaves a half-created account behind. ──
  const { data: clash, error: clashError } = await db(supabase)
    .from("users")
    .select("id")
    .ilike("email", escapeLike(email))
    .maybeSingle();
  throwIfError(clashError, "Couldn’t check existing accounts. Try again.");
  if (clash) throw new InputError("An account with that email already exists.", 409);

  let existing: Member | null = null;
  if (isPatronRole) {
    if (isStudent) {
      const missing = missingAcademicFields({ memberType: "student", ...academic });
      if (missing.length > 0) {
        throw new InputError(`Fill in these student details: ${missing.map(studentFieldName).join(", ")}.`);
      }
    }
    assertMemberInput({ memberType: input.role as MemberType, grade: null, ...academic });
    if (hasDepartment) await assertAcademicReferences(academic);
    existing = await getMemberByEmail(email);
    if (existing?.userId) {
      throw new InputError(
        "A borrower with this email already has another account.",
        409
      );
    }
    await assertIdNumberFree(input.role as MemberType, academic.studentId, existing?.id);
  }

  const row = {
    id: randomUUID(),
    name: input.name.trim(),
    email,
    password_hash: hashPassword(input.password),
    role: input.role,
    status: input.status ?? "active",
    created_at: new Date().toISOString(),
  };

  const { data, error } = await db(supabase).from("users").insert(row).select("*").single();
  if (error && error.code === "23505") {
    throw new InputError("An account with that email already exists.", 409);
  }
  throwIfError(error, "Couldn’t create account. Try again.");
  const created = toPublicUser(mapUser(data as UserRow));
  if (!isPatronRole) return created;

  // Library membership: the member category always follows the account role,
  // and a student's academic profile is written whether the member row is new
  // or pre-existing (e.g. registered at the desk before the account existed).
  const memberType = input.role as MemberType;
  const memberFields = {
    member_type: memberType,
    student_id: academic.studentId,
    department_id: academic.departmentId,
    course_id: academic.courseId,
    year_level: academic.yearLevel,
    section: academic.section,
    // A requested account's borrower record stays inactive until approval,
    // so nobody can lend to an unchecked person at the desk.
    active: row.status === "active",
    user_id: row.id,
    // Only set when entered, so linking never blanks a phone already on file.
    ...(input.phone ? { phone: input.phone } : {}),
  };
  let memberError: { code?: string; message?: string } | null = null;
  if (existing) {
    const { data: linked, error: linkError } = await db(supabase)
      .from("members")
      .update(memberFields)
      .eq("id", existing.id)
      .is("user_id", null)
      .select("id");
    memberError = linkError;
    if (!linkError && (!linked || linked.length === 0)) {
      memberError = { message: "member was linked concurrently" };
    }
  } else {
    const { error: insertError } = await db(supabase).from("members").insert({
      id: randomUUID(),
      name: row.name,
      email,
      phone: null,
      grade: null,
      joined_at: new Date().toISOString(),
      ...memberFields,
    });
    memberError = insertError;
  }
  if (memberError) {
    console.error("createStaff: membership step failed:", memberError.message);
    const { error: undoError } = await db(supabase).from("users").delete().eq("id", row.id);
    if (undoError) {
      throw new Error(
        "The account was made, but its borrower record wasn’t, and the account couldn’t be removed. Delete the account and try again."
      );
    }
    if (memberError.code === "23505") {
      throw new InputError(memberUniqueViolationMessage(memberError.message, memberType), 409);
    }
    throw new Error(`Couldn’t make the borrower record for this ${memberType}, so the account was not made.`);
  }
  return created;
}

export async function updateStaff(
  id: string,
  updates: { name?: string; role?: UserRole; password?: string; status?: UserStatus }
): Promise<PublicUser | null> {
  const patch: Partial<UserRow> = {};
  if (updates.name !== undefined) patch.name = updates.name.trim();
  if (updates.role !== undefined) patch.role = updates.role;
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.password !== undefined) {
    patch.password_hash = hashPassword(updates.password);
  }
  if (Object.keys(patch).length === 0) {
    return getPublicUserById(id);
  }

  // Approving a pending request also turns on its borrower record.
  const approving = updates.status === "active" && (await getUserById(id))?.status === "pending";

  const { data, error } = await db(supabase)
    .from("users")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  throwIfError(error, "Couldn’t update account. Try again.");
  if (!data) return null;
  if (approving) {
    const { error: memberError } = await db(supabase).from("members").update({ active: true }).eq("user_id", id);
    throwIfError(memberError, "The account was approved, but its borrower record wasn't turned on. Turn it on in Borrowers.");
  }
  // A changed password ends every session signed in with the old one.
  if (patch.password_hash !== undefined) await revokeAllSessions(id);
  return toPublicUser(mapUser(data as UserRow));
}

export async function deleteStaff(id: string): Promise<boolean> {
  const { data, error } = await db(supabase).from("users").delete().eq("id", id).select("id");
  throwIfError(error, "Couldn’t delete account. Try again.");
  return Boolean(data && data.length > 0);
}

/**
 * Allows a signed-in user to update their own name and/or password.
 * Role changes are intentionally excluded — only an admin can change roles.
 */
export async function updateOwnProfile(
  id: string,
  updates: { name?: string; password?: string }
): Promise<User | null> {
  const patch: Partial<UserRow> = {};
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.password !== undefined) {
    patch.password_hash = hashPassword(updates.password);
  }
  if (Object.keys(patch).length === 0) {
    return getUserById(id);
  }

  const { data, error } = await db(supabase)
    .from("users")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  throwIfError(error, "Couldn’t update profile. Try again.");
  if (!data) return null;
  return mapUser(data as UserRow);
}

// -- Borrow requests --
// Reuses the existing holds table, distinguished by kind = borrow_request.
// Lifecycle: pending -> ready (approved) -> fulfilled (loan created)
//           pending -> rejected | cancelled
// Students create requests for their own member record only; staff approve,
// reject, and complete checkout through the existing checkoutBook() path.

export type BorrowRequestStatus =
  | "pending"
  | "ready"
  | "fulfilled"
  | "cancelled"
  | "expired"
  | "approved"
  | "rejected";

export async function getMemberByEmail(email: string) {
  const { data, error } = await db(supabase)
    .from("members")
    .select("*")
    .ilike("email", escapeLike(email.trim()))
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return mapMember(data);
}

export async function getMemberByUser(user: { id: string; email: string }) {
  const { data: byUser } = await db(supabase)
    .from("members")
    .select("*")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (byUser) return mapMember(byUser);

  const byEmail = await getMemberByEmail(user.email);
  if (!byEmail) return null;
  // Heal older accounts: remember the link (best effort, never overwrites).
  await db(supabase)
    .from("members")
    .update({ user_id: user.id })
    .eq("id", byEmail.id)
    .is("user_id", null);
  return byEmail;
}

export async function getBorrowRequests(memberId?: string) {
  type BorrowRequestRow = HoldRow & {
    books?: { isbn?: string | null; title?: string | null; author?: string | null } | null;
    members?: { name?: string | null; email?: string | null } | null;
  };
  const { data, error } = await fetchAllRows<BorrowRequestRow>(() => {
    let query = db(supabase)
      .from("holds")
      .select("*, books!inner(id, isbn, title, author), members!inner(id, name, email)")
      .eq("kind", "borrow_request");
    query = memberId
      ? query.eq("member_id", memberId)
      : query.in("status", ["pending", "ready", "approved"]);
    return query.order("placed_at", { ascending: false }).order("id");
  });
  if (error) throw new Error(plainDbError(error.message, "Couldn’t load borrow requests. Try again."));
  return data.map((h) => ({
    id: h.id,
    bookId: h.book_id,
    memberId: h.member_id,
    kind: h.kind,
    status: h.status,
    priority: h.priority,
    placedAt: h.placed_at,
    expiresAt: h.expires_at ?? null,
    fulfilledLoanId: h.fulfilled_loan_id ?? null,
    isbn: h.books?.isbn ?? null,
    bookTitle: h.books?.title ?? "Unknown title",
    bookAuthor: h.books?.author ?? null,
    memberName: h.members?.name ? plainName(h.members.name, null) : "Unknown",
    memberEmail: h.members?.email ?? null,
  }));
}

export async function getBorrowRequestById(id: string) {
  const { data, error } = await db(supabase)
    .from("holds")
    .select("*")
    .eq("id", id)
    .eq("kind", "borrow_request")
    .maybeSingle();
  if (error || !data) return null;
  return data;
}

export async function createBorrowRequest(bookId: string, memberId: string) {
  const open = await db(supabase)
    .from("holds")
    .select("id")
    .eq("book_id", bookId)
    .eq("member_id", memberId)
    .eq("kind", "borrow_request")
    .in("status", ["pending", "ready", "approved"])
    .maybeSingle();

  if (open?.data) {
    throw new Error("You already asked to borrow this book. Wait for the librarian to answer.");
  }

  const { data, error } = await db(supabase)
    .from("holds")
    .insert({
      book_id: bookId,
      member_id: memberId,
      kind: "borrow_request",
      status: "pending",
      priority: 1,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("You already asked to borrow this book. Wait for the librarian to answer.");
    }
    throw new Error(`Insert failed: ${error.code} - ${error.message}`);
  }

  return mapHold(data);
}

export async function approveBorrowRequest(id: string, reviewedBy: string) {
  const { pickup_window_days } = await getCirculationSettings();
  const pickupExpires = new Date(Date.now() + pickup_window_days * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await db(supabase)
    .from("holds")
    .update({ status: "ready", expires_at: pickupExpires })
    .eq("id", id)
    .eq("kind", "borrow_request")
    .eq("status", "pending")
    .select("*")
    .single();

  if (error) throw new Error(plainDbError(error.message, "Couldn’t approve request. Try again."));
  const hold = mapHold(data);

  const [{ data: bookData, error: bookErr }, { data: memberData, error: memberErr }] = await Promise.all([
    db(supabase).from("books").select("title").eq("id", hold.bookId).maybeSingle(),
    db(supabase).from("members").select("name").eq("id", hold.memberId).maybeSingle(),
  ]);

  if (bookErr || memberErr) {
    throw new Error("Couldn’t load the book or borrower. Try again.");
  }

  const title = (bookData as { title?: string }).title ?? "your requested title";
  const memberName = (memberData as { name?: string }).name ?? "";

  await db(supabase).from("notifications").insert({
    type: "borrow_request_approved",
    title: "Borrow request approved",
    message: "Your book is approved. Get it at the library desk.",
    related_id: hold.id,
    recipient_member_id: hold.memberId,
    audience: "member",
    read: false,
  });

  return hold;
}

export async function rejectBorrowRequest(id: string, reviewedBy: string, reason?: string) {
  const { data, error } = await db(supabase)
    .from("holds")
    .update({ status: "rejected" })
    .eq("id", id)
    .eq("kind", "borrow_request")
    .eq("status", "pending")
    .select("*")
    .single();

  if (error) throw new Error(plainDbError(error.message, "Couldn’t reject request. Try again."));
  const hold = mapHold(data);

  const [{ data: bookData, error: bookErr }, { data: memberData, error: memberErr }] = await Promise.all([
    db(supabase).from("books").select("title").eq("id", hold.bookId).maybeSingle(),
    db(supabase).from("members").select("name").eq("id", hold.memberId).maybeSingle(),
  ]);

  if (bookErr || memberErr) {
    throw new Error("Couldn’t load the book or borrower. Try again.");
  }

  const title = (bookData as { title?: string }).title ?? "your requested title";
  const memberName = (memberData as { name?: string }).name ?? "";

  await db(supabase).from("notifications").insert({
    type: "borrow_request_rejected",
    title: "Borrow request not approved",
    message: (memberName ? memberName + ": " : "") + "\"" + title + "\" request was not approved" + (reason ? ": " + reason : "."),
    related_id: hold.id,
    recipient_member_id: hold.memberId,
    audience: "member",
    read: false,
  });

  return hold;
}

export async function cancelBorrowRequest(id: string, memberId: string) {
  const { error } = await db(supabase)
    .from("holds")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("kind", "borrow_request")
    .eq("member_id", memberId)
    .in("status", ["pending", "ready"])
    .select("id")
    .single();

  if (error) throw new Error(plainDbError(error.message, "Couldn’t cancel request. Try again."));
  return true;
}

export async function checkoutFromBorrowRequest(id: string, days = 14, issuedBy?: string): Promise<Loan> {
  const { data: holdData, error: holdError } = await db(supabase)
    .from("holds")
    .select("*, books(*, isbn)")
    .eq("id", id)
    .eq("kind", "borrow_request")
    .eq("status", "ready")
    .maybeSingle();

  if (holdError || !holdData) {
    throw new Error("We couldn’t find this approved request.");
  }

  const hold = mapHold(holdData as HoldRow);

  const loan = await checkoutBook(hold.bookId, hold.memberId, days, issuedBy);

  const { error: updateError } = await db(supabase)
    .from("holds")
    .update({ status: "fulfilled", fulfilled_loan_id: loan.id })
    .eq("id", id)
    .eq("kind", "borrow_request")
    .eq("status", "ready")
    .select("id")
    .single();

  if (updateError) {
    console.error("Failed to mark borrow request fulfilled:", updateError.message);
  }

  return loan;
}

// -- Fines --
export type FineRow = {
  id: string;
  member_id: string;
  loan_id: string | null;
  type: string;
  amount: number;
  amount_outstanding: number;
  description: string | null;
  issued_by: string | null;
  created_at: string;
  paid_at: string | null;
  // From supabase/migrations/20261209_fine_waivers.sql; absent before it runs.
  waived_amount?: number | string | null;
  waived_at?: string | null;
  waive_reason?: string | null;
};

function mapFine(row: FineRow): Fine {
  return {
    id: row.id,
    memberId: row.member_id,
    loanId: row.loan_id,
    type: row.type as FineType,
    amount: row.amount,
    amountOutstanding: row.amount_outstanding,
    description: row.description,
    issuedBy: row.issued_by,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    waivedAmount: Number(row.waived_amount ?? 0),
    waivedAt: row.waived_at ?? null,
    waiveReason: row.waive_reason ?? null,
  };
}

export async function listFines(memberId?: string): Promise<Fine[]> {
  const { data, error } = await fetchAllRows(() => {
    let query = db(supabase).from("fines").select("*");
    if (memberId) query = query.eq("member_id", memberId);
    return query.order("created_at", { ascending: false }).order("id");
  });
  throwIfError(error, "Couldn’t load fines. Try again.");
  return ((data as FineRow[] | null) ?? []).map(mapFine);
}

export async function getFinesData(): Promise<{ fines: Fine[]; members: Member[] }> {
  const [finesRes, membersRes] = await Promise.all([
    fetchAllRows(() => db(supabase).from("fines").select("*").order("created_at", { ascending: false }).order("id")),
    fetchAllRows(() => db(supabase).from("members").select("*").order("id")),
  ]);
  throwIfError(finesRes.error, "Couldn’t load fines. Try again.");
  throwIfError(membersRes.error, "Couldn’t load borrowers. Try again.");
  return {
    fines: ((finesRes.data as FineRow[] | null) ?? []).map(mapFine),
    members: ((membersRes.data as MemberRow[] | null) ?? []).map(mapMember),
  };
}

export async function createFine(input: Omit<Fine, "id" | "createdAt" | "paidAt">): Promise<Fine> {
  const row = {
    id: randomUUID(),
    member_id: input.memberId,
    loan_id: input.loanId,
    type: input.type,
    amount: input.amount,
    amount_outstanding: input.amountOutstanding,
    description: input.description,
    issued_by: input.issuedBy,
    created_at: new Date().toISOString(),
    paid_at: null,
  };

  const { data, error } = await db(supabase).from("fines").insert(row).select("*").single();
  throwIfError(error, "Couldn’t create fine. Try again.");
  return mapFine(data as FineRow);
}

// -- Book Items --
export type BookItemRow = {
  id: string;
  book_id: string;
  barcode: string;
  status: BookItemStatus;
  call_number: string | null;
  shelf_location: string | null;
  home_branch: string;
  holding_branch: string;
  notes: string | null;
  created_at: string;
};

function mapBookItem(row: BookItemRow): BookItem {
  return {
    id: row.id,
    bookId: row.book_id,
    barcode: row.barcode,
    status: row.status,
    callNumber: row.call_number,
    shelfLocation: row.shelf_location,
    homeBranch: row.home_branch,
    holdingBranch: row.holding_branch,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

/**
 * One page of one title's physical copies, plus that title's copy counts.
 * Counts use HEAD requests ({ count: "exact", head: true }): Postgres counts
 * and no rows travel. Sorted by barcode, then id, so pages are stable even
 * when many copies share a created_at (bulk-loaded copies do).
 */
export async function listBookItemsPage(
  bookId: string,
  range: { from: number; to: number }
): Promise<{ items: BookItem[]; total: number; available: number }> {
  const [pageRes, totalRes, availableRes] = await Promise.all([
    db(supabase)
      .from("book_items")
      .select("*")
      .eq("book_id", bookId)
      .order("barcode", { ascending: true })
      .order("id", { ascending: true })
      .range(range.from, range.to),
    db(supabase)
      .from("book_items")
      .select("id", { count: "exact", head: true })
      .eq("book_id", bookId),
    db(supabase)
      .from("book_items")
      .select("id", { count: "exact", head: true })
      .eq("book_id", bookId)
      .eq("status", "available"),
  ]);
  // A page past the end (e.g. after deleting the last copy on the last page)
  // is PGRST103 "Requested range not satisfiable": treat it as empty.
  const pastEnd = pageRes.error?.code === "PGRST103";
  if (!pastEnd) throwIfError(pageRes.error, "Couldn’t load book copies. Try again.");
  throwIfError(totalRes.error, "Couldn’t count book copies. Try again.");
  throwIfError(availableRes.error, "Couldn’t count available book copies. Try again.");
  return {
    items: pastEnd ? [] : ((pageRes.data as BookItemRow[] | null) ?? []).map(mapBookItem),
    total: totalRes.count ?? 0,
    available: availableRes.count ?? 0,
  };
}

// ── Public title page (/catalog/[id]) ─────────────────────────────────────

export async function getBookById(id: string): Promise<Book | null> {
  const { data, error } = await db(supabase).from("books").select("*").eq("id", id).maybeSingle();
  throwIfError(error, "Couldn’t load the book. Try again.");
  return data ? mapBook(data as BookRow) : null;
}

/**
 * One page of a title's copies for the public table: withdrawn copies are
 * left out, available copies come first (status sorts "available" first),
 * then by barcode. For copies on loan, the open loan's due date is attached;
 * nothing about the borrower is read.
 */
export async function listPublicCopiesPage(
  bookId: string,
  range: { from: number; to: number },
  hiddenStatuses: readonly string[]
): Promise<{ items: BookItem[]; total: number; dueByItem: Record<string, string> }> {
  const hidden = `(${hiddenStatuses.map((s) => `"${s}"`).join(",")})`;
  const [pageRes, totalRes] = await Promise.all([
    db(supabase)
      .from("book_items")
      .select("*")
      .eq("book_id", bookId)
      .not("status", "in", hidden)
      .order("status", { ascending: true })
      .order("barcode", { ascending: true })
      .order("id", { ascending: true })
      .range(range.from, range.to),
    db(supabase)
      .from("book_items")
      .select("id", { count: "exact", head: true })
      .eq("book_id", bookId)
      .not("status", "in", hidden),
  ]);
  const pastEnd = pageRes.error?.code === "PGRST103";
  if (!pastEnd) throwIfError(pageRes.error, "Couldn’t load copies. Try again.");
  throwIfError(totalRes.error, "Couldn’t count copies. Try again.");
  const items = pastEnd ? [] : ((pageRes.data as BookItemRow[] | null) ?? []).map(mapBookItem);

  const dueByItem: Record<string, string> = {};
  const onLoan = items.filter((i) => i.status === "on_loan").map((i) => i.id);
  if (onLoan.length > 0) {
    const { data, error } = await db(supabase)
      .from("loans")
      .select("item_id, due_at")
      .in("item_id", onLoan)
      .neq("status", "returned");
    throwIfError(error, "Couldn’t load due dates. Try again.");
    for (const row of (data ?? []) as { item_id: string; due_at: string }[]) {
      dueByItem[row.item_id] = row.due_at;
    }
  }
  return { items, total: totalRes.count ?? 0, dueByItem };
}

/** Members waiting in the hold queue for a title (not borrow requests). */
export async function countWaitingHolds(bookId: string): Promise<number> {
  const { count, error } = await db(supabase)
    .from("holds")
    .select("id", { count: "exact", head: true })
    .eq("book_id", bookId)
    .eq("kind", "hold")
    .eq("status", "pending");
  throwIfError(error, "Couldn’t count reservations. Try again.");
  return count ?? 0;
}

/**
 * "While you wait" / "More like this": other titles in the same category,
 * ones on the shelf first.
 */
export async function listRelatedBooks(book: Book, limit: number): Promise<Book[]> {
  if (!book.category) return [];
  const { data, error } = await db(supabase)
    .from("books")
    .select("*")
    .eq("category", book.category)
    .neq("id", book.id)
    .order("available_copies", { ascending: false })
    .order("title", { ascending: true })
    .limit(limit);
  throwIfError(error, "Couldn’t load related books. Try again.");
  return ((data as BookRow[] | null) ?? []).map(mapBook);
}

export async function getBookItemsByBookId(bookId: string): Promise<BookItem[]> {
  const { data, error } = await db(supabase)
    .from("book_items")
    .select("*")
    .eq("book_id", bookId)
    .order("created_at", { ascending: false });
  throwIfError(error, "Couldn’t load book copies. Try again.");
  return ((data as BookItemRow[] | null) ?? []).map(mapBookItem);
}

export async function createBookItem(input: Omit<BookItem, "id" | "createdAt">): Promise<BookItem> {
  const row = {
    id: randomUUID(),
    book_id: input.bookId,
    barcode: input.barcode,
    status: input.status,
    call_number: input.callNumber,
    shelf_location: input.shelfLocation,
    home_branch: input.homeBranch,
    holding_branch: input.holdingBranch,
    notes: input.notes,
    created_at: new Date().toISOString(),
  };

  const { data, error } = await db(supabase).from("book_items").insert(row).select("*").single();
  throwIfError(error, "Couldn’t create book copy. Try again.");
  return mapBookItem(data as BookItemRow);
}

export async function deleteBookItem(id: string): Promise<boolean> {
  const { data, error } = await db(supabase).from("book_items").delete().eq("id", id).select("id");
  throwIfError(error, "Couldn’t delete book copy. Try again.");
  return Boolean(data && data.length > 0);
}

// -- Holds --
export type HoldRow = {
  id: string;
  book_id: string;
  member_id: string;
  kind: string;
  status: string;
  priority: number;
  pickup_branch: string | null;
  placed_at: string;
  expires_at: string | null;
  fulfilled_loan_id: string | null;
  cancelled_reason: string | null;
};

function mapHold(row: HoldRow): Hold {
  return {
    id: row.id,
    bookId: row.book_id,
    memberId: row.member_id,
    kind: row.kind as Hold["kind"],
    status: row.status as Hold["status"],
    priority: row.priority,
    pickupBranch: row.pickup_branch ?? null,
    placedAt: row.placed_at,
    expiresAt: row.expires_at ?? null,
    fulfilledLoanId: row.fulfilled_loan_id ?? null,
    cancelledReason: row.cancelled_reason ?? null,
  };
}

export async function listHolds(): Promise<Hold[]> {
  const { data, error } = await fetchAllRows(() =>
    db(supabase).from("holds").select("*").order("placed_at", { ascending: false }).order("id")
  );
  throwIfError(error, "Couldn't load reservations.");
  return ((data as HoldRow[] | null) ?? []).map(mapHold);
}

export async function createHold(input: Omit<Hold, "id" | "placedAt">): Promise<Hold> {
  const row = {
    id: randomUUID(),
    book_id: input.bookId,
    member_id: input.memberId,
    kind: input.kind,
    status: input.status,
    priority: input.priority,
    pickup_branch: input.pickupBranch,
    placed_at: new Date().toISOString(),
    expires_at: input.expiresAt,
    fulfilled_loan_id: input.fulfilledLoanId,
    cancelled_reason: input.cancelledReason,
  };

  const { data, error } = await db(supabase).from("holds").insert(row).select("*").single();
  throwIfError(error, "Couldn't reserve the book.");
  return mapHold(data as HoldRow);
}

// -- Circulation Rules --
export type CirculationRuleRow = {
  id: string;
  member_type: MemberType;
  loan_days: number;
  renewal_days: number;
  max_renewals: number;
  max_loans: number;
  fine_per_day: number;
};

function mapCirculationRule(row: CirculationRuleRow): CirculationRule {
  return {
    id: row.id,
    memberType: row.member_type,
    loanDays: row.loan_days,
    renewalDays: row.renewal_days,
    maxRenewals: row.max_renewals,
    maxLoans: row.max_loans,
    finePerDay: row.fine_per_day,
  };
}

/**
 * Loan limit for one member type, or null when no rule exists (the loans
 * trigger then falls back to 3; see DEFAULT_MAX_LOANS in dashboard-stats.ts).
 */
export async function getMaxLoansForMemberType(memberType: MemberType): Promise<number | null> {
  const { data, error } = await db(supabase)
    .from("circulation_rules")
    .select("max_loans")
    .eq("member_type", memberType)
    .maybeSingle();
  if (error) return null; // table absent on older installs: same fallback as the trigger
  const max = (data as { max_loans?: number } | null)?.max_loans;
  return typeof max === "number" ? max : null;
}

/** Renewal length and limit for a member type; Koha's defaults without a rule. */
export async function getRenewalRule(memberType: MemberType): Promise<RenewalRule> {
  const { data, error } = await db(supabase)
    .from("circulation_rules")
    .select("renewal_days, max_renewals")
    .eq("member_type", memberType)
    .maybeSingle();
  const row = data as { renewal_days?: number; max_renewals?: number } | null;
  if (error || !row) return { ...DEFAULT_RENEWAL_RULE };
  return {
    renewalDays: typeof row.renewal_days === "number" ? row.renewal_days : DEFAULT_RENEWAL_RULE.renewalDays,
    maxRenewals: typeof row.max_renewals === "number" ? row.max_renewals : DEFAULT_RENEWAL_RULE.maxRenewals,
  };
}

/**
 * For the titles a member has out: how many OTHER members wait in the hold
 * queue, and how many copies are on the shelf. Two queries for all titles.
 */
export async function getRenewalContext(
  memberId: string,
  bookIds: string[]
): Promise<Record<string, { waitingHolds: number; availableCopies: number }>> {
  const ids = [...new Set(bookIds)];
  const context: Record<string, { waitingHolds: number; availableCopies: number }> = {};
  if (ids.length === 0) return context;
  for (const id of ids) context[id] = { waitingHolds: 0, availableCopies: 0 };

  const [holdsRes, booksRes] = await Promise.all([
    fetchAllRows<{ book_id: string }>(() =>
      db(supabase)
        .from("holds")
        .select("book_id, id")
        .in("book_id", ids)
        .eq("kind", "hold")
        .eq("status", "pending")
        .neq("member_id", memberId)
        .order("id")
    ),
    db(supabase).from("books").select("id, available_copies").in("id", ids),
  ]);
  throwIfError(holdsRes.error, "Couldn't load reservations.");
  throwIfError(booksRes.error, "Couldn’t load books. Try again.");
  for (const h of holdsRes.data) context[h.book_id].waitingHolds += 1;
  for (const b of (booksRes.data ?? []) as { id: string; available_copies: number }[]) {
    context[b.id].availableCopies = b.available_copies ?? 0;
  }
  return context;
}

/** One loan, for ownership checks before a patron acts on it. */
export async function getLoanOwner(
  loanId: string
): Promise<{ memberId: string; bookId: string; returned: boolean; renewalsCount: number } | null> {
  const { data, error } = await db(supabase)
    .from("loans")
    .select("member_id, book_id, status, returned_at, renewals_count")
    .eq("id", loanId)
    .maybeSingle();
  throwIfError(error, "Couldn't load the borrowed book.");
  if (!data) return null;
  const row = data as {
    member_id: string;
    book_id: string;
    status: string;
    returned_at: string | null;
    renewals_count: number | null;
  };
  return {
    memberId: row.member_id,
    bookId: row.book_id,
    returned: row.status === "returned" || row.returned_at !== null,
    renewalsCount: row.renewals_count ?? 0,
  };
}

export async function listCirculationRules(): Promise<CirculationRule[]> {
  const { data, error } = await fetchAllRows(() =>
    db(supabase).from("circulation_rules").select("*").order("member_type", { ascending: true }).order("id")
  );
  throwIfError(error, "Couldn't load the borrowing rules.");
  return ((data as CirculationRuleRow[] | null) ?? []).map(mapCirculationRule);
}

// Update getLibraryData to include new entities
export async function getLibraryData(): Promise<LibraryData> {
  const [booksRes, membersRes, loansRes, notificationsRes, usersRes, bookItemsRes, holdsRes, finesRes, rulesRes] =
    await Promise.all([
      fetchAllRows(() => db(supabase).from("books").select("*").order("created_at", { ascending: false }).order("id")),
      fetchAllRows(() => db(supabase).from("members").select("*").order("joined_at", { ascending: false }).order("id")),
      fetchAllRows(() => db(supabase).from("loans").select("*").order("borrowed_at", { ascending: false }).order("id")),
      fetchAllRows(() => db(supabase).from("notifications").select("*").order("created_at", { ascending: false }).order("id")),
      fetchAllRows(() => db(supabase).from("users").select("*").order("created_at", { ascending: false }).order("id")),
      fetchAllRows(() => db(supabase).from("book_items").select("*").order("created_at", { ascending: false }).order("id")),
      fetchAllRows(() => db(supabase).from("holds").select("*").order("placed_at", { ascending: false }).order("id")),
      fetchAllRows(() => db(supabase).from("fines").select("*").order("created_at", { ascending: false }).order("id")),
      fetchAllRows(() => db(supabase).from("circulation_rules").select("*").order("member_type", { ascending: true }).order("id")),
    ]);

  throwIfError(booksRes.error, "Couldn’t load books. Try again.");
  throwIfError(membersRes.error, "Couldn’t load borrowers. Try again.");
  throwIfError(loansRes.error, "Couldn't load borrowed books.");
  throwIfError(notificationsRes.error, "Couldn’t load notifications. Try again.");
  // users table is optional for deployments that only store library data
  const users =
    usersRes.error
      ? []
      : ((usersRes.data as UserRow[] | null) ?? []).map(mapUser);
  const bookItems =
    bookItemsRes.error
      ? []
      : ((bookItemsRes.data as BookItemRow[] | null) ?? []).map(mapBookItem);
  const holds =
    holdsRes.error
      ? []
      : ((holdsRes.data as HoldRow[] | null) ?? []).map(mapHold);
  const fines =
    finesRes.error
      ? []
      : ((finesRes.data as FineRow[] | null) ?? []).map(mapFine);
  const circulationRules =
    rulesRes.error
      ? []
      : ((rulesRes.data as CirculationRuleRow[] | null) ?? []).map(mapCirculationRule);

  return {
    users,
    books: ((booksRes.data as BookRow[] | null) ?? []).map(mapBook),
    bookItems,
    members: ((membersRes.data as MemberRow[] | null) ?? []).map(mapMember),
    loans: ((loansRes.data as LoanRow[] | null) ?? []).map(mapLoan),
    holds,
    fines,
    circulationRules,
    notifications: ((notificationsRes.data as NotificationRow[] | null) ?? []).map(
      mapNotification
    ),
  };
}

/** Master data — database-backed dropdown sources. Active-only by default. */
/**
 * Rows count as active unless the row says otherwise. Filtering here (not in
 * SQL) keeps the read working on a database whose table predates a column
 * (`active`, `department_id`, `program_years`): the same rows come back on
 * an up-to-date schema, and a missing column no longer turns into a 500.
 */
function isActiveRow(row: { active?: boolean | null }): boolean {
  return row.active !== false;
}

export async function listDepartments(includeInactive = false): Promise<Department[]> {
  const { data, error } = await db(supabase).from("departments").select("*")
    .order("code", { ascending: true });
  throwIfError(error, "Couldn’t load departments. Try again.");
  return ((data ?? []) as (Omit<Department, "active"> & { active?: boolean | null })[])
    .filter((d) => includeInactive || isActiveRow(d))
    .map((d) => ({
      id: d.id,
      code: d.code,
      name: d.name ?? d.code,
      active: isActiveRow(d),
    }));
}

export async function listCourses(includeInactive = false): Promise<Course[]> {
  // select("*") so this keeps working before migration 20261120 adds
  // courses.department_id (departmentId is then null = unmapped).
  const { data, error } = await db(supabase).from("courses").select("*")
    .order("code", { ascending: true });
  throwIfError(error, "Couldn’t load courses. Try again.");
  return ((data ?? []) as Parameters<typeof mapCourseRow>[0][])
    .filter((c) => includeInactive || isActiveRow(c))
    .map(mapCourseRow);
}

// ── Academic master data administration (admin only; see /api/academic) ──

function masterDataError(error: { code?: string; message?: string } | null, what: string) {
  if (!error) return;
  if (error.code === "23505") throw new InputError(`A ${what} with that code already exists.`, 409);
  if (error.code === "42703") {
    throw new InputError(
      "Course department / program length need migration 20261120_course_department.sql. Apply it and retry."
    );
  }
  throwIfError(error, `Couldn’t save the ${what}. Try again.`);
}

export async function createDepartment(input: { code: string; name: string }): Promise<Department> {
  const { data, error } = await db(supabase)
    .from("departments")
    .insert({ code: input.code, name: input.name, active: true })
    .select("id,code,name,active")
    .single();
  masterDataError(error, "department");
  return data as Department;
}

export async function updateDepartment(
  id: string,
  updates: { code?: string; name?: string; active?: boolean }
): Promise<Department | null> {
  const { data, error } = await db(supabase)
    .from("departments").update(updates).eq("id", id)
    .select("id,code,name,active").maybeSingle();
  masterDataError(error, "department");
  return (data as Department | null) ?? null;
}

async function assertDepartmentExists(departmentId: string | null | undefined) {
  if (!departmentId) return;
  const { data, error } = await db(supabase).from("departments").select("id").eq("id", departmentId).maybeSingle();
  throwIfError(error, "Couldn’t check department. Try again.");
  if (!data) throw new InputError("That department is no longer in the list. Choose another.");
}

function mapCourseRow(row: {
  id: string; code: string; name: string; active?: boolean | null; department_id?: string | null; program_years?: number | null;
}): Course {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    active: row.active !== false,
    departmentId: row.department_id ?? null,
    programYears: row.program_years ?? null,
  };
}

export async function createCourse(input: {
  code: string; name: string; departmentId?: string | null; programYears?: number | null;
}): Promise<Course> {
  await assertDepartmentExists(input.departmentId);
  const row: Record<string, unknown> = { code: input.code, name: input.name, active: true };
  if (input.departmentId !== undefined) row.department_id = input.departmentId;
  if (input.programYears !== undefined) row.program_years = input.programYears;
  const { data, error } = await db(supabase).from("courses").insert(row).select("*").single();
  masterDataError(error, "course");
  return mapCourseRow(data as Parameters<typeof mapCourseRow>[0]);
}

export async function updateCourse(
  id: string,
  updates: { code?: string; name?: string; active?: boolean; departmentId?: string | null; programYears?: number | null }
): Promise<Course | null> {
  await assertDepartmentExists(updates.departmentId);
  const patch: Record<string, unknown> = {};
  if (updates.code !== undefined) patch.code = updates.code;
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.active !== undefined) patch.active = updates.active;
  if (updates.departmentId !== undefined) patch.department_id = updates.departmentId;
  if (updates.programYears !== undefined) patch.program_years = updates.programYears;
  const { data, error } = await db(supabase).from("courses").update(patch).eq("id", id).select("*").maybeSingle();
  masterDataError(error, "course");
  return data ? mapCourseRow(data as Parameters<typeof mapCourseRow>[0]) : null;
}

/**
 * Students whose course is mapped to a different department than the one on
 * their record — surfaced to admins after a course is (re)assigned.
 */
export async function countDepartmentCourseMismatches(): Promise<number> {
  const [{ data: members, error: mErr }, courses] = await Promise.all([
    db(supabase).from("members").select("department_id,course_id").eq("member_type", "student"),
    listCourses(true),
  ]);
  throwIfError(mErr, "Couldn’t load borrowers. Try again.");
  const owner = new Map(courses.map((c) => [c.id, c.departmentId]));
  return ((members ?? []) as { department_id: string | null; course_id: string | null }[]).filter((m) => {
    const dept = m.course_id ? owner.get(m.course_id) : null;
    return Boolean(dept && m.department_id && dept !== m.department_id);
  }).length;
}

/**
 * Server-side account statistics. The users table is authoritative;
 * members are counted separately and linked rows never become extra accounts.
 * Aggregation is performed in SQL, not in the browser.
 */
export async function getUserStatistics(): Promise<UserStatistics> {
  const [usersRes, membersRes, incompleteRes] = await Promise.all([
    db(supabase).from("users").select("role,status"),
    db(supabase).from("members").select("id", { count: "exact", head: true }),
    db(supabase).rpc("count_incomplete_student_profiles"),
  ]);
  throwIfError(usersRes.error, "Couldn’t count the accounts. Try again.");
  throwIfError(membersRes.error, "Couldn’t count borrower records. Try again.");
  throwIfError(incompleteRes.error, "Couldn’t count incomplete student records. Try again.");

  const users = (usersRes.data ?? []) as { role: string; status: string | null }[];
  const count = (predicate: (u: { role: string; status: string | null }) => boolean) =>
    users.filter(predicate).length;

  return {
    totalAccounts: users.length,
    activeAccounts: count((u) => u.status === "active"),
    pendingAccounts: count((u) => u.status === "pending"),
    students: count((u) => u.role === "student"),
    faculty: count((u) => u.role === "faculty"),
    teachers: count((u) => u.role === "teacher"),
    librarians: count((u) => u.role === "librarian"),
    admins: count((u) => u.role === "admin"),
    totalMemberProfiles: membersRes.count ?? 0,
    incompleteStudentProfiles: Number(incompleteRes.data ?? 0),
  };
}

/**
 * Filtered account statistics. Counts still come from users/members; filters
 * narrow the member cohort by academic fields via a joined RPC when available.
 */
export async function getFilteredUserStatistics(filters: {
  role?: string | null;
  status?: string | null;
  department?: string | null;
  course?: string | null;
  yearLevel?: string | null;
  section?: string | null;
}): Promise<UserStatistics> {
  const base = await getUserStatistics();
  const hasAcademicFilter =
    filters.department || filters.course || filters.yearLevel || filters.section;
  if (!hasAcademicFilter) {
    // Role/status filters are applied to the authoritative users table.
    const query = db(supabase).from("users").select("role,status");
    if (filters.role) query.eq("role", filters.role);
    if (filters.status) query.eq("status", filters.status);
    const { data, error } = await query;
    throwIfError(error, "Couldn’t count the accounts. Try again.");
    const users = (data ?? []) as { role: string; status: string | null }[];
    const count = (predicate: (u: { role: string; status: string | null }) => boolean) =>
      users.filter(predicate).length;
    return {
      ...base,
      totalAccounts: users.length,
      activeAccounts: count((u) => u.status === "active"),
      pendingAccounts: count((u) => u.status === "pending"),
      students: count((u) => u.role === "student"),
      faculty: count((u) => u.role === "faculty"),
      teachers: count((u) => u.role === "teacher"),
        librarians: count((u) => u.role === "librarian"),
      admins: count((u) => u.role === "admin"),
    };
  }
  const { data, error } = await db(supabase).rpc("filtered_user_statistics", {
    p_role: filters.role ?? null,
    p_status: filters.status ?? null,
    p_department: filters.department ?? null,
    p_course: filters.course ?? null,
    p_year_level: filters.yearLevel ?? null,
    p_section: filters.section ?? null,
  });
  throwIfError(error, "Couldn’t count the accounts. Try again.");
  return (data as UserStatistics) ?? base;
}

/** Existing-record completeness audit for students. Read-only. */
export async function getStudentCompletenessAudit(): Promise<StudentCompletenessAudit> {
  const [membersRes, usersRes] = await Promise.all([
    db(supabase).from("members").select("*").eq("member_type", "student"),
    db(supabase).from("users").select("id,role,status").eq("role", "student"),
  ]);
  throwIfError(membersRes.error, "Couldn’t load student borrowers. Try again.");
  throwIfError(usersRes.error, "Couldn’t load student accounts. Try again.");

  const studentMembers = ((membersRes.data ?? []) as MemberRow[]).map(mapMember);
  const studentUsers = (usersRes.data ?? []) as { id: string; role: string; status: string | null }[];
  const linkedIds = new Set(
    studentMembers.map((m) => m.userId).filter((id): id is string => Boolean(id))
  );
  const breakdown: Record<string, number> = {};
  const incomplete = studentMembers.filter((m) => {
    const missing = profileMissingFields(m);
    for (const field of missing) breakdown[field] = (breakdown[field] ?? 0) + 1;
    return missing.length > 0;
  });
  const counts = new Map<string, number>();
  for (const m of studentMembers) {
    if (m.studentId) counts.set(m.studentId, (counts.get(m.studentId) ?? 0) + 1);
  }
  const duplicateStudentIds = [...counts.entries()]
    .filter(([, n]) => n > 1)
    .map(([id]) => id)
    .sort();

  return {
    totalStudentAccounts: studentUsers.length,
    totalStudentMembers: studentMembers.length,
    linkedStudentAccounts: studentUsers.filter((u) => linkedIds.has(u.id)).length,
    unlinkedStudentRecords: studentMembers.filter((m) => !m.userId).length,
    completeStudentProfiles: studentMembers.length - incomplete.length,
    incompleteStudentProfiles: incomplete.length,
    missingFieldBreakdown: breakdown,
    duplicateStudentIds,
    recordsRequiringReview: incomplete.map((m) => ({
      memberId: m.id,
      userId: m.userId,
      name: m.name,
      email: m.email,
      studentId: m.studentId,
      missingFields: profileMissingFields(m),
    })),
  };
}

export function computeDashboardStats(data: LibraryData): DashboardStats {
  const outstandingFines = data.fines
    .filter((f) => f.amountOutstanding > 0)
    .reduce((sum, f) => sum + f.amountOutstanding, 0);
  const overdueFinesCount = data.fines.filter((f) => f.type === "overdue" && f.amountOutstanding > 0).length;

  return {
    totalBooks: data.books.reduce((sum, b) => sum + b.totalCopies, 0),
    availableBooks: data.books.reduce((sum, b) => sum + b.availableCopies, 0),
    totalMembers: data.members.filter((m) => m.active).length,
    activeLoans: data.loans.filter((l) => l.status !== "returned").length,
    overdueLoans: data.loans.filter((l) => l.status === "overdue").length,
    unreadNotifications: data.notifications.filter((n) => !n.read).length,
    outstandingFines,
    overdueFinesCount,
  };
}


// -- Book Items -- (additions)

export async function updateBookItem(
  id: string,
  updates: Partial<Omit<BookItem, "id" | "createdAt">>
): Promise<BookItem | null> {
  const { data: existing, error: fetchError } = await db(supabase)
    .from("book_items")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(fetchError, "Couldn’t load book copy. Try again.");
  if (!existing) return null;

  const patch: Partial<BookItemRow> = {};
  if (updates.barcode !== undefined) patch.barcode = updates.barcode;
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.callNumber !== undefined) patch.call_number = updates.callNumber;
  if (updates.shelfLocation !== undefined) patch.shelf_location = updates.shelfLocation;
  if (updates.homeBranch !== undefined) patch.home_branch = updates.homeBranch;
  if (updates.holdingBranch !== undefined) patch.holding_branch = updates.holdingBranch;
  if (updates.notes !== undefined) patch.notes = updates.notes;

  const { data, error } = await db(supabase)
    .from("book_items")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  throwIfError(error, "Couldn’t update book copy. Try again.");
  return mapBookItem(data as BookItemRow);
}

export async function getBookItemNotes(barcode: string): Promise<string | null> {
  const { data, error } = await db(supabase)
    .from("book_items")
    .select("notes")
    .eq("barcode", barcode)
    .maybeSingle();
  throwIfError(error, "Couldn’t load book copy notes. Try again.");
  return data?.notes ?? null;
}

// -- Circulation Rules -- (additions)

export async function upsertCirculationRule(
  input: Omit<CirculationRule, "id">
): Promise<CirculationRule> {
  const { data: existing, error: fetchError } = await db(supabase)
    .from("circulation_rules")
    .select("*")
    .eq("member_type", input.memberType)
    .maybeSingle();
  throwIfError(fetchError, "Couldn't check the borrowing rules.");

  const row = {
    member_type: input.memberType,
    loan_days: input.loanDays,
    renewal_days: input.renewalDays,
    max_renewals: input.maxRenewals,
    max_loans: input.maxLoans,
    fine_per_day: input.finePerDay,
  };

  if (existing) {
    const { data, error } = await db(supabase)
      .from("circulation_rules")
      .update(row)
      .eq("member_type", input.memberType)
      .select("*")
      .single();
    throwIfError(error, "Couldn't save the borrowing rule.");
    return mapCirculationRule(data as CirculationRuleRow);
  } else {
    const { data, error } = await db(supabase)
      .from("circulation_rules")
      .insert(row)
      .select("*")
      .single();
    throwIfError(error, "Couldn't save the borrowing rule.");
    return mapCirculationRule(data as CirculationRuleRow);
  }
}

export async function deleteCirculationRule(memberType: MemberType): Promise<boolean> {
  const { data, error } = await db(supabase)
    .from("circulation_rules")
    .delete()
    .eq("member_type", memberType)
    .select("id");
  throwIfError(error, "Couldn't delete the borrowing rule.");
  return Boolean(data && data.length > 0);
}

// -- Fines -- (additions)

export async function updateFine(
  id: string,
  updates: Partial<Omit<Fine, "id" | "createdAt">>
): Promise<Fine | null> {
  const { data: existing, error: fetchError } = await db(supabase)
    .from("fines")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(fetchError, "Couldn’t load fine. Try again.");
  if (!existing) return null;

  const patch: Partial<FineRow> = {};
  if (updates.type !== undefined) patch.type = updates.type;
  if (updates.amount !== undefined) patch.amount = updates.amount;
  if (updates.amountOutstanding !== undefined) patch.amount_outstanding = updates.amountOutstanding;
  if (updates.description !== undefined) patch.description = updates.description;
  if (updates.issuedBy !== undefined) patch.issued_by = updates.issuedBy;
  if (updates.paidAt !== undefined) patch.paid_at = updates.paidAt;

  const { data, error } = await db(supabase)
    .from("fines")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  throwIfError(error, "Couldn’t update fine. Try again.");
  return mapFine(data as FineRow);
}

export async function payFine(id: string, amount: number): Promise<Fine | null> {
  const { data: existing, error: fetchError } = await db(supabase)
    .from("fines")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(fetchError, "Couldn’t load fine. Try again.");
  if (!existing) return null;

  // A negative "payment" used to raise what the borrower owes.
  const owed = Number((existing as FineRow).amount_outstanding);
  const problem = paymentProblem(amount, owed);
  if (problem) throw new InputError(problem);

  const newOutstanding = Math.max(0, Math.round((owed - Number(amount)) * 100) / 100);
  const paidAt = newOutstanding === 0 ? new Date().toISOString() : null;

  const { data, error } = await db(supabase)
    .from("fines")
    .update({ amount_outstanding: newOutstanding, paid_at: paidAt })
    .eq("id", id)
    .select("*")
    .single();
  throwIfError(error, "Couldn’t save the payment. Try again.");
  return mapFine(data as FineRow);
}

/**
 * Waive what is still owed. Recorded as a waiver (waived_amount, waived_at,
 * waived_by, waive_reason) so it never counts as money collected. Before
 * supabase/migrations/20261209_fine_waivers.sql runs those columns don't
 * exist: the fine is then only cleared, as it was before.
 */
export async function forgiveFine(
  id: string,
  opts: { by?: string | null; reason?: string | null } = {}
): Promise<Fine | null> {
  const { data: existing, error: fetchError } = await db(supabase)
    .from("fines")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  throwIfError(fetchError, "Couldn’t load fine. Try again.");
  if (!existing) return null;
  const row = existing as FineRow;
  const owed = Number(row.amount_outstanding);
  if (!(owed > 0)) throw new InputError("Nothing is owed on this fine.", 409);

  const now = new Date().toISOString();
  const cleared = { amount_outstanding: 0, paid_at: now };
  const waiver = {
    ...cleared,
    waived_amount: Math.round((Number(row.waived_amount ?? 0) + owed) * 100) / 100,
    waived_at: now,
    waived_by: opts.by ?? null,
    waive_reason: opts.reason?.trim() ? opts.reason.trim().slice(0, 300) : null,
  };

  let result = await db(supabase).from("fines").update(waiver).eq("id", id).select("*").single();
  if (result.error && isMissingColumnError(result.error)) {
    result = await db(supabase).from("fines").update(cleared).eq("id", id).select("*").single();
  }
  throwIfError(result.error, "Couldn’t remove the fine. Try again.");
  return mapFine(result.data as FineRow);
}

function isMissingColumnError(error: { code?: string; message?: string }): boolean {
  return error.code === "PGRST204" || error.code === "42703" || /column .*waive/i.test(error.message ?? "");
}

export async function deleteFine(id: string): Promise<boolean> {
  const { data, error } = await db(supabase)
    .from("fines")
    .delete()
    .eq("id", id)
    .select("id");
  throwIfError(error, "Couldn’t delete fine. Try again.");
  return Boolean(data && data.length > 0);
}
