import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability } from "@/lib/authz";
import { listCirculationRules, upsertCirculationRule } from "@/lib/store";
import { parseRuleInput } from "@/lib/circulation-rule-input";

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
    const body = (await request.json()) as Record<string, unknown>;
    const parsed = parseRuleInput(body?.memberType, body ?? {});
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const rule = await upsertCirculationRule(parsed.rule);
    return NextResponse.json(rule, { status: 201 });
  } catch (error) {
    return serverError("POST /api/circulation-rules", error, { error: error instanceof Error ? error.message : "Couldn't save the borrowing rule." }, 500);
  }
}
