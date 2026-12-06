import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseRuleInput } from "./circulation-rule-input.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

const good = { loanDays: 14, renewalDays: 7, maxRenewals: 2, maxLoans: 3, finePerDay: 1.5 };

test("a complete rule is accepted; form text numbers are read", () => {
  const r = parseRuleInput("student", { ...good, loanDays: "21" });
  assert.deepEqual(r, { ok: true, rule: { memberType: "student", ...good, loanDays: 21 } });
});

test("blank, negative, fractional or huge values are refused in plain words", () => {
  assert.deepEqual(parseRuleInput("student", { ...good, maxLoans: "" }), { ok: false, error: "Enter a number for Max books." });
  assert.deepEqual(parseRuleInput("student", { ...good, loanDays: 0 }), { ok: false, error: "Days to borrow must be between 1 and 365." });
  assert.deepEqual(parseRuleInput("student", { ...good, maxRenewals: 1.5 }), { ok: false, error: "Max extensions must be a whole number." });
  assert.deepEqual(parseRuleInput("student", { ...good, finePerDay: -1 }), { ok: false, error: "Fine per day must be between 0 and 1000." });
});

test("only known account types get a rule", () => {
  assert.equal(parseRuleInput("admin", good).ok, false);
  assert.equal(parseRuleInput(undefined, good).ok, false);
  assert.equal(parseRuleInput("teacher", good).ok, true);
});

test("System settings edits and deletes a rule at its own address", () => {
  const page = read("src/app/(desk)/settings/page.tsx");
  assert.match(page, /`\/api\/circulation-rules\/\$\{encodeURIComponent\(editingRule\.memberType\)\}`/);
  assert.match(page, /`\/api\/circulation-rules\/\$\{encodeURIComponent\(memberType\)\}`/);
  assert.doesNotMatch(page, /apiJson\("\/api\/circulation-rules", \{\s*method: (editingRule|"DELETE")/, "no PATCH or DELETE to the list address");
  for (const rel of ["src/app/api/circulation-rules/route.ts", "src/app/api/circulation-rules/[memberType]/route.ts"]) {
    assert.match(read(rel), /parseRuleInput\(|isRuleMemberType\(/, `${rel} checks its input`);
  }
});
