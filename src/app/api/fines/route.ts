import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability, requireSession } from "@/lib/authz";
import { canAccess, isPatron } from "@/lib/permissions";
import { listFines, getFinesData, createFine, getMemberByUser } from "@/lib/store";

export async function GET(request: Request) {
  const { user, response } = await requireSession();
  if (!user) return response;

  const url = new URL(request.url);
  const memberId = url.searchParams.get("memberId");

  try {
    if (canAccess(user, "loans.manage")) {
      if (memberId) return NextResponse.json({ fines: await listFines(memberId) });
      return NextResponse.json(await getFinesData());
    }
    // Every patron role (student, faculty, teacher) sees only
    // their own fines; the member is resolved from the session, never a param.
    if (isPatron(user)) {
      const me = await getMemberByUser(user);
      if (!me) return NextResponse.json({ fines: [] });
      return NextResponse.json({ fines: await listFines(me.id) });
    }
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  } catch (error) {
    return serverError("GET /api/fines", error, { error: error instanceof Error ? error.message : "Couldn’t load fines. Try again." }, 500);
  }
}

export async function POST(request: Request) {
  const { user, response } = await requireCapability(
    "loans.manage",
    "Only librarians and admins can create fines."
  );
  if (!user) return response;

  try {
    const body = await request.json();
    const { memberId, loanId, type, amount, amountOutstanding, description, issuedBy } = body;
    if (!memberId || !type || amount === undefined || amountOutstanding === undefined) {
      return NextResponse.json({ error: "Fill in all the needed fields." }, { status: 400 });
    }
    const fine = await createFine({
      memberId: String(memberId).trim(),
      loanId: loanId ? String(loanId).trim() : null,
      type: String(type) as import("@/lib/types").FineType,
      amount: Number(amount),
      amountOutstanding: Number(amountOutstanding),
      description: description ? String(description).trim() : null,
      issuedBy: issuedBy ? String(issuedBy).trim() : null,
    });
    return NextResponse.json(fine, { status: 201 });
  } catch (error) {
    return serverError("POST /api/fines", error, { error: error instanceof Error ? error.message : "Couldn’t create fine. Try again." }, 500);
  }
}
