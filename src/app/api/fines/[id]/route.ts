import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability, requireSession } from "@/lib/authz";
import { canAccess } from "@/lib/permissions";
import { updateFine, payFine, forgiveFine, deleteFine } from "@/lib/store";
import { InputError } from "@/lib/academic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireCapability(
    "loans.manage",
    "Only librarians and admins can update fines."
  );
  if (!user) return response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { type, amount, amountOutstanding, description, issuedBy, paidAt, action } = body;
    
    // Handle special actions
    if (action === "pay") {
      const fine = await payFine(id, Number(amount));
      if (!fine) return NextResponse.json({ error: "Fine not found." }, { status: 404 });
      return NextResponse.json(fine);
    }
    if (action === "forgive") {
      const reason = typeof body.reason === "string" ? body.reason : null;
      const fine = await forgiveFine(id, { by: user.id, reason });
      if (!fine) return NextResponse.json({ error: "Fine not found." }, { status: 404 });
      return NextResponse.json(fine);
    }

    const fine = await updateFine(id, {
      type: type !== undefined ? String(type) as import("@/lib/types").FineType : undefined,
      amount: amount !== undefined ? Number(amount) : undefined,
      amountOutstanding: amountOutstanding !== undefined ? Number(amountOutstanding) : undefined,
      description: description !== undefined ? (description ? String(description).trim() : null) : undefined,
      issuedBy: issuedBy !== undefined ? (issuedBy ? String(issuedBy).trim() : null) : undefined,
      paidAt: paidAt !== undefined ? (paidAt ? String(paidAt) : null) : undefined,
    });
    if (!fine) return NextResponse.json({ error: "Fine not found." }, { status: 404 });
    return NextResponse.json(fine);
  } catch (error) {
    if (error instanceof InputError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return serverError("PATCH /api/fines/[id]", error, { error: error instanceof Error ? error.message : "Couldn’t update fine. Try again." }, 500);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireCapability(
    "loans.manage",
    "Only librarians and admins can delete fines."
  );
  if (!user) return response;

  try {
    const { id } = await params;
    const success = await deleteFine(id);
    if (!success) return NextResponse.json({ error: "Fine not found." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("DELETE /api/fines/[id]", error, { error: error instanceof Error ? error.message : "Couldn’t delete fine. Try again." }, 500);
  }
}
