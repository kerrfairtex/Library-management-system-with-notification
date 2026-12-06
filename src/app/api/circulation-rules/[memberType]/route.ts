import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability } from "@/lib/authz";
import { upsertCirculationRule, deleteCirculationRule } from "@/lib/store";
import { isRuleMemberType, parseRuleInput } from "@/lib/circulation-rule-input";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ memberType: string }> }
) {
  const { user, response } = await requireCapability(
    "staff.manage",
    "Only admins can change the borrowing rules."
  );
  if (!user) return response;

  try {
    const { memberType } = await params;
    const body = (await request.json()) as Record<string, unknown>;
    // Every value is required: a missing one used to fall back to a default
    // silently, so a half-filled form could change the rule unnoticed.
    const parsed = parseRuleInput(memberType, body ?? {});
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const rule = await upsertCirculationRule(parsed.rule);

    return NextResponse.json(rule);
  } catch (error) {
    return serverError("PATCH /api/circulation-rules/[memberType]", error, { error: error instanceof Error ? error.message : "Couldn't save the borrowing rule." }, 500);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ memberType: string }> }
) {
  const { user, response } = await requireCapability(
    "staff.manage",
    "Only admins can delete borrowing rules."
  );
  if (!user) return response;

  try {
    const { memberType } = await params;

    if (!isRuleMemberType(memberType)) {
      return NextResponse.json({ error: "Choose an account type: student, faculty, teacher or staff." }, { status: 400 });
    }

    const deleted = await deleteCirculationRule(memberType);
    if (!deleted) return NextResponse.json({ error: "Borrowing rule not found." }, { status: 404 });

    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("DELETE /api/circulation-rules/[memberType]", error, { error: error instanceof Error ? error.message : "Couldn't delete the borrowing rule." }, 500);
  }
}
