import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability } from "@/lib/authz";
import { listCirculationRules, upsertCirculationRule } from "@/lib/store";

export async function GET() {
  const { user, response } = await requireCapability(
    "staff.manage",
    "Only admins can change the borrowing rules."
  );
  if (!user) return response;

  try {
    const rules = await listCirculationRules();
    return NextResponse.json({ circulationRules: rules });
  } catch (error) {
    return serverError("GET /api/circulation-rules", error, { error: error instanceof Error ? error.message : "Couldn't load the borrowing rules." }, 500);
  }
}

export async function POST(request: Request) {
  const { user, response } = await requireCapability(
    "staff.manage",
    "Only admins can change the borrowing rules."
  );
  if (!user) return response;

  try {
    const body = await request.json();
    const { memberType, loanDays, renewalDays, maxRenewals, maxLoans, finePerDay } = body;
    if (!memberType || loanDays === undefined || renewalDays === undefined || maxRenewals === undefined || maxLoans === undefined || finePerDay === undefined) {
      return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
    }
    const rule = await upsertCirculationRule({
      memberType: String(memberType) as import("@/lib/types").MemberType,
      loanDays: Number(loanDays),
      renewalDays: Number(renewalDays),
      maxRenewals: Number(maxRenewals),
      maxLoans: Number(maxLoans),
      finePerDay: Number(finePerDay),
    });
    return NextResponse.json(rule, { status: 201 });
  } catch (error) {
    return serverError("POST /api/circulation-rules", error, { error: error instanceof Error ? error.message : "Couldn't save the borrowing rule." }, 500);
  }
}
