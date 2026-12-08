// Force rebuild: 2026-10-03T09:02:55.455202
import { getCirculationSettings } from "@/lib/settings";
import { NextRequest, NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability, requireSession } from "@/lib/authz";
import { isPatron } from "@/lib/permissions";
import { supabase } from "@/lib/supabase";
import {
  getMemberByUser,
  getBorrowRequests,
  createBorrowRequest,
  approveBorrowRequest,
  rejectBorrowRequest,
  cancelBorrowRequest,
  checkoutFromBorrowRequest,
  isAccountPending,
} from "@/lib/store";



/*

  Borrow requests API — student self-service request flow + staff approval.

  POST   /api/borrow-requests            student only  create request
  GET    /api/borrow-requests            student: own requests
                                         staff (loans.manage): pending/ready to review
  PATCH  /api/borrow-requests  {id,action}
                                         student: cancel own pending/ready request
                                         staff: approve | reject | checkout

  The request lifecycle lives in the existing holds table with
  kind = 'borrow_request'. Actual checkout still goes through the
  authoritative checkoutBook() / checkout_loan() path.

*/

export async function POST(request: NextRequest) {
  const { user, response: sessionResponse } = await requireSession();
  if (!user) return sessionResponse;

  // Any patron (student, faculty, teacher) may request to borrow
  // for themselves. Staff check books out directly at the desk instead.
  if (!isPatron(user)) {
    return NextResponse.json(
      { error: "Borrow requests are for students and school staff. Librarians check out books at the desk." },
      { status: 403 }
    );
  }

  // The requesting account must be active, not pending approval.
  if (await isAccountPending(user.email)) {
    return NextResponse.json(
      { error: "Your account is waiting for a librarian to approve it. Bring your school ID to the library desk." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const bookId = String(body.bookId ?? "");
    if (!bookId) {
      return NextResponse.json(
        { error: "bookId is required." },
        { status: 400 }
      );
    }

    // Resolve the patron record for this student. Never trust a memberId
    // supplied by the caller — derive it from the authenticated session.
    const member = await getMemberByUser(user);
    if (!member) {
      return NextResponse.json(
        { error: "Your account has no borrower record yet. Please ask at the library desk." },
        { status: 400 }
      );
    }
    if (!member.active) {
      return NextResponse.json(
        { error: "Your library account is turned off. Please ask at the library desk." },
        { status: 403 }
      );
    }

    // Verify the book exists.
    const { data: bookRow, error: bookLookError } = await supabase
      .from("books")
      .select("id, title, available_copies")
      .eq("id", bookId)
      .maybeSingle();

    if (bookLookError) {
      return serverError("POST /api/borrow-requests", bookLookError, { error: "Couldn’t look up book. Try again." }, 500);
    }
    if (!bookRow) {
      return NextResponse.json(
        { error: "Book not found." },
        { status: 404 }
      );
    }

    const hold = await createBorrowRequest(bookId, member.id);

    // Notify the student that the request was submitted.
    await supabase.from("notifications").insert({
      type: "borrow_request_submitted",
      title: "Borrow request submitted",
      message: "You requested \"" + (bookRow.title ?? "a book") + "\". A librarian will check your request.",
      related_id: hold.id,
      recipient_member_id: member.id,
      audience: "member",
      read: false,
    });

    return NextResponse.json({ request: hold }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Couldn’t submit request. Try again." },
      { status: 400 }
    );
  }
}

export async function GET(request: NextRequest) {
  const { user, response: sessionResponse } = await requireSession();
  if (!user) return sessionResponse;

  try {
    if (isPatron(user)) {
      // Patrons see only their own requests.
      const member = await getMemberByUser(user);
      const requests = member ? await getBorrowRequests(member.id) : [];
      return NextResponse.json({ requests });
    }

    // Staff with loans.manage see pending and approved requests for review.
    const { user: staff, response: staffResponse } = await requireCapability(
      "loans.manage",
      "Only librarians and admins can answer borrow requests."
    );
    if (!staff) return staffResponse;

    const requests = await getBorrowRequests();
    return NextResponse.json({ requests });
  } catch (error) {
    return serverError("GET /api/borrow-requests", error, { error: error instanceof Error ? error.message : "Couldn’t load requests. Try again." }, 500);
  }
}

export async function PATCH(request: NextRequest) {
  const { user, response: sessionResponse } = await requireSession();
  if (!user) return sessionResponse;

  try {
    const body = await request.json();
    const id = String(body.id ?? "");
    const action = String(body.action ?? "");
    if (!id || !action) {
      return NextResponse.json(
        { error: "Something is missing from the request. Try again." },
        { status: 400 }
      );
    }

    // —— Patrons: may cancel their own pending/ready request. ——
    if (isPatron(user)) {
      if (!["cancel"].includes(action)) {
        return NextResponse.json(
          { error: "You can only cancel your own borrow requests." },
          { status: 403 }
        );
      }
      const member = await getMemberByUser(user);
      if (!member) {
        return NextResponse.json(
          { error: "Your account has no borrower record yet. Please ask at the library desk." },
          { status: 400 }
        );
      }
      await cancelBorrowRequest(id, member.id);
      return NextResponse.json({ success: true });
    }

    // —— Staff (loans.manage): approve, reject, or checkout. ——
    const { user: staff, response: staffResponse } = await requireCapability(
      "loans.manage",
      "Only librarians and admins can answer borrow requests."
    );
    if (!staff) return staffResponse;

    if (!["approve", "reject", "checkout"].includes(action)) {
      return NextResponse.json(
        { error: "That action can’t be used here." },
        { status: 400 }
      );
    }

    if (action === "approve") {
      const hold = await approveBorrowRequest(id, staff.id);
      return NextResponse.json({ request: hold });
    }

    if (action === "reject") {
      const hold = await rejectBorrowRequest(id, staff.id, body.reason);
      return NextResponse.json({ request: hold });
    }

    if (action === "checkout") {
      const { loan_period_days, max_loan_days } = await getCirculationSettings();
      const days = Number(body.days ?? loan_period_days);
      if (!Number.isInteger(days) || days < 1 || days > max_loan_days) {
        return NextResponse.json(
          { error: `Days to borrow must be a whole number from 1 to ${max_loan_days}.` },
          { status: 400 }
        );
      }
      const loan = await checkoutFromBorrowRequest(id, days, staff.id);
      return NextResponse.json({ loan }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Couldn’t update request. Try again." },
      { status: 400 }
    );
  }
}
