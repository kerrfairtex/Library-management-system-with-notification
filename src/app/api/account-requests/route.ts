import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { supabase, db } from "@/lib/supabase";
import { createStaff, listCourses, listDepartments } from "@/lib/store";
import { InputError } from "@/lib/academic";
import { clientIp, rateLimitAsync as rateLimit } from "@/lib/rate-limit";
import {
  REQUEST_MAX_PER_IP,
  REQUEST_WINDOW_MS,
  parseAccountRequest,
  requestNotice,
} from "@/lib/account-request";

/**
 * Public "Request an account" (see src/lib/account-request.ts).
 *   GET   active departments and courses, for the form's lists.
 *   POST  saves a PENDING borrower account and tells the librarians. It can't
 *         sign in until a librarian checks the school ID and approves it.
 */
export async function GET() {
  try {
    const [departments, courses] = await Promise.all([listDepartments(false), listCourses(false)]);
    return NextResponse.json({ departments, courses });
  } catch (error) {
    return serverError("GET /api/account-requests", error, { error: "The department list isn't available right now." }, 500);
  }
}

export async function POST(request: Request) {
  const limit = await rateLimit(`account-request:ip:${clientIp(request)}`, REQUEST_MAX_PER_IP, REQUEST_WINDOW_MS);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests from this device. Try again later, or ask at the library desk." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Request not sent. Reload the page and try again." }, { status: 400 });
  }

  const parsed = parseAccountRequest(body ?? {});
  if (!parsed.ok) {
    // A bot filled the hidden field: answer as if it worked, save nothing.
    if (parsed.bot) return NextResponse.json({ success: true }, { status: 201 });
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const input = parsed.input;

  try {
    const created = await createStaff({ ...input, status: "pending" });
    const notice = requestNotice({ ...input, studentId: input.academic.studentId });
    const { error: noticeError } = await db(supabase).from("notifications").insert({
      type: "pending_approval",
      title: notice.title,
      message: notice.message,
      related_id: created.id,
      audience: "staff",
      read: false,
      created_at: new Date().toISOString(),
    });
    // The request is saved either way; it still shows on the Borrowers page.
    if (noticeError) console.error("[account-requests] staff notice not saved:", noticeError.message);
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    if (error instanceof InputError) {
      const message = /already exists|already linked/i.test(error.message)
        ? "There is already an account or request for this email. Sign in, or ask at the library desk."
        : error.message;
      return NextResponse.json({ error: message }, { status: error.status });
    }
    return serverError("POST /api/account-requests", error, { error: "Your request wasn't sent. Try again, or ask at the library desk." }, 500);
  }
}
