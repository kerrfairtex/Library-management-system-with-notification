import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
/** SQL without comment lines, so wording in the header can't satisfy a check. */
const code = (rel: string) =>
  read(rel).split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");

const NOTICE_UP = "supabase/migrations/20261207_plain_notice_wording.sql";
const NOTICE_DOWN = "supabase/migrations/20261207_plain_notice_wording_down.sql";
const COMMUNITY = "supabase/migrations/20261206_remove_community.sql";

// [function, old literal as it appears in SQL, new literal]
const SWAPS: Array<[string, string, string]> = [
  ["trap_holds", "'Your hold is ready'", "'Your reserved book is ready'"],
  ["sweep_loan_statuses", "'Overdue loan'", "'Overdue book'"],
  ["sweep_loan_statuses", "'). Renew it from My loans or return it to the library desk.'", "'). Extend it from My borrowed books or return it to the library desk.'"],
  ["renew_loan", "'Loan renewed'", "'Due date extended'"],
  ["checkout_loan", "'Book checked out'", "'Book lent'"],
  ["checkout_loan", `' checked out "'`, `' borrowed "'`],
];

test("both new migrations stop on a project whose tables are not TRAC's (shared account)", () => {
  for (const file of [NOTICE_UP, NOTICE_DOWN, COMMUNITY]) {
    const sql = code(file);
    assert.match(sql, /information_schema\.columns/, `${file} checks table columns`);
    assert.match(sql, /'password_hash'/, `${file} fingerprints users`);
    assert.match(sql, /raise exception 'Stopped, nothing changed: public\.% do not look like TRAC tables/, file);
    assert.match(read(file), /wapnzuawqhekgkqpgphj/, `${file} names the TRAC project`);
    // The guard runs first, before anything is changed.
    const guard = sql.indexOf("do not look like TRAC tables");
    const firstChange = sql.search(/\b(alter table|delete from|execute replace)\b/);
    assert.ok(guard > 0 && firstChange > guard, `${file}: guard before first change`);
  }
});

test("notice wording migration only swaps text inside functions, never table rows", () => {
  for (const file of [NOTICE_UP, NOTICE_DOWN]) {
    const sql = code(file);
    assert.doesNotMatch(sql, /\b(update|insert into|delete from|truncate|drop|alter table)\b/i, file);
    assert.match(sql, /pg_get_functiondef\(f\.oid\)/);
    assert.match(sql, /execute replace\(v_def, r\.old_text, r\.new_text\)/);
    assert.match(sql, /appears % times/, "ambiguous text stops the run");
    assert.match(sql, /function public\.% does not exist/, "missing function stops the run");
  }
});

test("each swap is listed both ways, and the old text exists in the live definitions", () => {
  const up = code(NOTICE_UP);
  const down = code(NOTICE_DOWN);
  assert.match(up, /as t\(n, fn, old_text, new_text\)/);
  assert.match(down, /as t\(n, fn, new_text, old_text\)/, "down runs the same pairs in reverse");
  const sources: Record<string, string[]> = {
    trap_holds: ["supabase/migrations/20261124_hold_queue.sql"],
    sweep_loan_statuses: ["supabase/migrations/20261125_patron_notices.sql"],
    renew_loan: ["supabase/migrations/20261123_circulation_rules_enforced.sql"],
    checkout_loan: ["supabase/schema.sql", "supabase/FIX_RPC_CALLS.sql"],
  };
  for (const [fn, oldText, newText] of SWAPS) {
    for (const sql of [up, down]) {
      const row = sql.split("\n").findIndex((l) => l.includes(`'${fn}'`) && l.includes(`$q$${oldText}$q$`));
      assert.ok(row >= 0, `${fn}: ${oldText} listed`);
      assert.ok(sql.split("\n")[row + 1].includes(`$q$${newText}$q$`), `${fn}: ${newText} follows`);
    }
    for (const src of sources[fn]) {
      assert.ok(read(src).includes(oldText), `${src} contains ${oldText}`);
    }
  }
});

test("renew_loan's error text is left alone: the app and the verify script match on it", () => {
  assert.doesNotMatch(code(NOTICE_UP), /Renewal limit reached|Cannot renew/);
  assert.match(read("scripts/verify-loan-guards.sh"), /Cannot renew a returned loan\./);
});

test("the check-out notice says 'Book checked out', guarded and safe to rerun", () => {
  const up = readFileSync(join(ROOT, "supabase/migrations/20261212_checked_out_notice.sql"), "utf8");
  assert.match(up, /v_old constant text := \$q\$'Book lent'\$q\$/);
  assert.match(up, /v_new constant text := \$q\$'Book checked out'\$q\$/);
  assert.match(up, /do not look like TRAC tables/);
  assert.match(up, /already says Book checked out, skipped/);
  assert.match(up, /update public\.notifications set title = 'Book checked out' where title = 'Book lent'/);
  const down = readFileSync(join(ROOT, "supabase/migrations/20261212_checked_out_notice_down.sql"), "utf8");
  assert.match(down, /set title = 'Book lent' where title = 'Book checked out'/);
});
