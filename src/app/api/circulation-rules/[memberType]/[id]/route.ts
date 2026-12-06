import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability } from "@/lib/authz";
import { upsertCirculationRule, deleteCirculationRule, listCirculationRules } from "@/lib/store";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireCapability(
    "staff.manage",
    "Only admins can change the borrowing rules."
  );
  if (!user) return response;

  try {
    const { id: memberType } = await params; // Using member_type as the identifier
    const body = await request.json();
    const { loanDays, renewalDays, maxRenewals, maxLoans, finePerDay } = body;
    
    const rule = await upsertCirculationRule({
      memberType: memberType as "student" | "faculty" | "teacher" | "staff",
      loanDays: loanDays !== undefined ? Number(loanDays) : 14,
      renewalDays: renewalDays !== undefined ? Number(renewalDays) : 7,
      maxRenewals: maxRenewals !== undefined ? Number(maxRenewals) : 2,
      maxLoans: maxLoans !== undefined ? Number(maxLoans) : 3,
      finePerDay: finePerDay !== undefined ? Number(finePerDay) : 0,
    });
    return NextResponse.json(rule);
  } catch (error) {
    return serverError("PATCH /api/circulation-rules/[memberType]/[id]", error, { error: error instanceof Error ? error.message : "Couldn't save the borrowing rule." }, 500);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireCapability(
    "staff.manage",
    "Only admins can change the borrowing rules."
  );
  if (!user) return response;

  try {
    const { id: memberType } = await params;
    const success = await deleteCirculationRule(memberType as "student" | "faculty" | "teacher" | "staff");
    if (!success) return NextResponse.json({ error: "Borrowing rule not found." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("DELETE /api/circulation-rules/[memberType]/[id]", error, { error: error instanceof Error ? error.message : "Couldn't delete the borrowing rule." }, 500);
  }
}
