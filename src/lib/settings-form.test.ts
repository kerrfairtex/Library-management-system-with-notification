import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CIRCULATION_DEFAULTS, parseCirculationSetting, parseDayChoices, settingsConflict } from "./circulation-settings.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

test("day choices are typed as plain text, not JSON", () => {
  assert.deepEqual(parseDayChoices("7, 14, 21, 30"), { ok: true, value: [7, 14, 21, 30] });
  assert.deepEqual(parseDayChoices("21 7,7;14"), { ok: true, value: [7, 14, 21] }, "any separator, sorted, no repeats");
  assert.equal(parseDayChoices("").ok, false);
  assert.equal(parseDayChoices("7, two").ok, false);
  assert.equal(parseDayChoices("0, 7").ok, false);
  assert.equal(parseDayChoices("7.5").ok, false);
});

test("messages name the setting the way the page does", () => {
  const r = parseCirculationSetting("pickup_window_days", 99);
  assert.equal(r.ok, false);
  assert.match((r as { error: string }).error, /^Days to pick up must be a whole number from 1 to 30\.$/);
  assert.equal(/loan_period_days/.test((parseCirculationSetting("loan_period_days", "x") as { error: string }).error), false);
});

test("settings that contradict each other are refused", () => {
  const base = { ...CIRCULATION_DEFAULTS, max_loan_days: 30 };
  assert.equal(settingsConflict({ ...base, loan_period_days: 14, loan_period_options: [7, 14, 30], max_renewal_days: 14 }), null);
  assert.match(settingsConflict({ ...base, loan_period_days: 45, loan_period_options: [7], max_renewal_days: 7 })!, /Usual days to borrow \(45\)/);
  assert.match(settingsConflict({ ...base, loan_period_days: 14, loan_period_options: [7, 60, 90], max_renewal_days: 7 })!, /Day choices 60, 90 are more than/);
  assert.match(settingsConflict({ ...base, loan_period_days: 14, loan_period_options: [7], max_renewal_days: 45 })!, /Most days one extension adds/);
});

test("the settings API checks the saved settings together", () => {
  assert.match(read("src/app/api/settings/circulation/route.ts"), /settingsConflict\(\{ \.\.\.\(await getCirculationSettings\(\)\), \.\.\.changed \}/);
});

test("settings page: no JSON box, no saving defaults while loading, one rule per account type", () => {
  const page = read("src/app/(desk)/settings/page.tsx");
  assert.equal(/JSON list|JSON.parse/.test(page), false, "no JSON box to type in");
  assert.equal(/<textarea/.test(page), false);
  assert.match(page, /disabled=\{!formReady \|\| busy\}/);
  assert.match(page, /typesWithoutRule\.map\(/, "Add a rule offers only account types without one");
  assert.match(page, /Undo changes/);
});
