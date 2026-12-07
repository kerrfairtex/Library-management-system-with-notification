import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
// The test runner rewrites ".ts" to ".js" in compiled tests; map it back.
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");
/** SQL without comment lines, so wording in the header can't satisfy a check. */
const code = (rel: string) =>
  read(rel).split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");

const UP = "supabase/migrations/20261210_auto_overdue_fines.sql";
const DOWN = "supabase/migrations/20261210_auto_overdue_fines_down.sql";
const BACKFILL = "supabase/catch-up/20261210_overdue_fines_backfill.sql";

test("fine migrations stop on a project whose tables are not TRAC's, before changing anything", () => {
  for (const file of [UP, DOWN]) {
    const sql = code(file);
    assert.match(read(file), /wapnzuawqhekgkqpgphj/, `${file} names the TRAC project`);
    assert.match(sql, /'password_hash'/, `${file} fingerprints users`);
    const guard = sql.indexOf("do not look like TRAC tables");
    const firstChange = sql.search(/\b(create unique index|create or replace function|drop function|drop index)\b/);
    assert.ok(guard > 0 && firstChange > guard, `${file}: guard before first change`);
  }
});

test("assess_overdue_fines charges by Manila calendar days at the borrower type's rate, one fine per loan", () => {
  const sql = code(UP);
  assert.match(sql, /create unique index if not exists fines_one_overdue_per_loan/);
  assert.match(sql, /coalesce\(v_loan\.returned_at, now\(\)\) at time zone 'Asia\/Manila'/);
  assert.match(sql, /circulation_rules cr on cr\.member_type = m\.member_type/);
  assert.match(sql, /continue when v_amount <= 0/, "a ₱0 rate charges nothing");
  // Top-ups keep money already paid and never touch a waived fine.
  assert.match(sql, /v_fine\.waived_at is null and v_amount > v_fine\.amount/);
  assert.match(sql, /amount_outstanding = v_fine\.amount_outstanding \+ \(v_amount - v_fine\.amount\)/);
});

test("only the server can run assess_overdue_fines", () => {
  const sql = code(UP);
  assert.doesNotMatch(sql, /security definer/i);
  assert.match(sql, /revoke execute on function public\.assess_overdue_fines\(uuid\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.assess_overdue_fines\(uuid\) to service_role/);
});

test("undo keeps fines already charged", () => {
  assert.doesNotMatch(code(DOWN), /delete from|truncate/i);
});

test("backfill previews read-only and leaves the charging step commented out", () => {
  const live = code(BACKFILL);
  assert.doesNotMatch(live, /\b(insert|update|delete|assess_overdue_fines)\b/i, "only the preview runs as-is");
  assert.match(read(BACKFILL), /-- select sum\(a\.fines_created\)/);
});

test("a late return and the nightly job both charge fines, without failing when they can't", () => {
  const store = read("src/lib/store.ts");
  const returnBook = store.slice(store.indexOf("export async function returnBook"), store.indexOf("export type FineAssessResult"));
  assert.match(returnBook, /try \{\s*await assessOverdueFines\(loan\.id\);\s*\} catch/);
  assert.match(store, /error\?\.code === "PGRST202"\) \{\s*return \{ loansChecked: 0, finesCreated: 0, finesUpdated: 0, skipped: true \}/);

  const cron = read("src/app/api/cron/refresh-loans/route.ts");
  const sweep = cron.indexOf("await sweepLoanStatuses()");
  const assess = cron.indexOf("fines = await assessOverdueFines()");
  assert.ok(sweep > 0 && assess > sweep, "fines are charged after loans are stamped overdue");
  assert.match(cron, /\.\.\.result, fines,/);
});
