import { NextRequest, NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability, requireSession } from "@/lib/authz";
import { db, supabase } from "@/lib/supabase";
import {
  getCirculationSettings,
  invalidateCirculationSettings,
  parseCirculationSetting,
  settingsConflict,
  type CirculationSettings,
} from "@/lib/settings";

export async function GET() {
  const { user, response } = await requireSession();
  if (!user) return response;
  try {
    return NextResponse.json(await getCirculationSettings());
  } catch (error) {
    return serverError("GET /api/settings/circulation", error, { error: "Couldn’t load the settings. Try again." }, 500);
  }
}

export async function PATCH(request: NextRequest) {
  const { user, response } = await requireCapability(
    "staff.manage",
    "Only admins can change settings."
  );
  if (!user) return response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The request couldn’t be read. Try again." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Choose the settings to change." }, { status: 400 });
  }

  const updates = [];
  const changed: Partial<Record<keyof CirculationSettings, number | number[]>> = {};
  for (const [key, value] of Object.entries(body)) {
    const parsed = parseCirculationSetting(key, value);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    changed[parsed.key] = parsed.value;
    updates.push({
      key: `circulation.${parsed.key}`,
      value: parsed.value,
      category: "circulation",
      updated_by: user.id,
    });
  }
  if (updates.length === 0) {
    return NextResponse.json({ error: "No settings to save." }, { status: 400 });
  }

  try {
    // The saved settings must agree with each other, e.g. the usual loan
    // can't be longer than the longest loan allowed.
    const conflict = settingsConflict({ ...(await getCirculationSettings()), ...changed } as CirculationSettings);
    if (conflict) return NextResponse.json({ error: conflict }, { status: 400 });

    const { error } = await db(supabase).from("settings").upsert(updates);
    if (error) throw new Error(error.message);
    invalidateCirculationSettings();
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("PATCH /api/settings/circulation", error, { error: "Couldn’t save the settings. Try again." }, 500);
  }
}
