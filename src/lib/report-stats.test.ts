import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { borrowedPerMonth, csvCell, finesForPeriod, inPeriod, periodStart, toCsv, topCounts } from "./report-stats.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

const NOW = new Date(2026, 11, 6, 15, 0, 0); // 6 Dec 2026, local time

test("periods start where people expect", () => {
  assert.equal(periodStart("month", NOW)!.getTime(), new Date(2026, 11, 1).getTime());
  assert.equal(periodStart("year", NOW)!.getTime(), new Date(2026, 0, 1).getTime());
  assert.equal(periodStart("30d", NOW)!.getTime(), new Date(2026, 10, 7).getTime(), "today plus the 29 days before");
  assert.equal(periodStart("all", NOW), null);
  assert.equal(inPeriod(new Date(2026, 10, 30).toISOString(), periodStart("month", NOW)), false);
  assert.equal(inPeriod(new Date(2026, 11, 2).toISOString(), periodStart("month", NOW)), true);
  assert.equal(inPeriod(null, null), false);
});

test("borrowed per month: last 6 calendar months, oldest first, empty months kept", () => {
  const rows = borrowedPerMonth(
    [
      { borrowedAt: new Date(2026, 11, 2).toISOString() },
      { borrowedAt: new Date(2026, 11, 3).toISOString() },
      { borrowedAt: new Date(2026, 6, 10).toISOString() },
      { borrowedAt: new Date(2026, 5, 30).toISOString() }, // June: too old
    ],
    NOW
  );
  assert.deepEqual(rows.map((r) => r.label), ["Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026"]);
  assert.deepEqual(rows.map((r) => r.value), [1, 0, 0, 0, 0, 2]);
});

test("top counts: highest first, ties keep first-seen order, limit applies", () => {
  const top = topCounts(["a", "b", "b", "c", "a", "d", "e", "f"], (x) => x, 3);
  assert.deepEqual(top.map((t) => [t.key, t.count]), [["a", 2], ["b", 2], ["c", 1]]);
});

test("fines in a period: payments and waivers apart; still owed is today's", () => {
  const start = periodStart("month", NOW);
  const inMonth = new Date(2026, 11, 3).toISOString();
  const before = new Date(2026, 9, 3).toISOString();
  const m = finesForPeriod(
    [
      { amount: 50, amountOutstanding: 0, paidAt: inMonth },                                   // paid 50
      { amount: 40, amountOutstanding: 0, paidAt: inMonth, waivedAmount: 40, waivedAt: inMonth }, // waived 40
      { amount: 30, amountOutstanding: 0, paidAt: inMonth, waivedAmount: 10, waivedAt: inMonth }, // paid 20, waived 10
      { amount: 25, amountOutstanding: 0, paidAt: before },                                     // too old
      { amount: 15, amountOutstanding: 15, paidAt: null },                                      // owed
    ],
    start
  );
  assert.deepEqual(m, { collected: 70, waived: 50, owed: 15 });
});

test("CSV: quotes, double quotes, and no formulas from text", () => {
  assert.equal(csvCell('He said "hi", then left'), '"He said ""hi"", then left"');
  assert.equal(csvCell("=HYPERLINK(\"x\")"), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell(-5), "-5", "numbers stay numbers");
  assert.equal(csvCell(null), "");
  assert.equal(toCsv(["A", "B"], [["x", 1]]), "A,B\r\nx,1\r\n");
});

test("reports page: period picker, fines figures, CSV, honest about the 1,000 cap", () => {
  const page = read("src/app/(desk)/reports/page.tsx");
  assert.match(page, /PERIODS\.map\(/);
  assert.match(page, /finesForPeriod\(fines, start\)/);
  assert.match(page, /Download list \(CSV\)/);
  assert.match(page, /hasMore/);
  assert.equal(/all-time/.test(page), false, "no 'all-time' figure taken from a capped list");
});

test("Reports reads the clock in a way React allows (no endless re-render)", () => {
  const page = read("src/app/(desk)/reports/page.tsx");
  // useSyncExternalStore's getSnapshot must return a cached value; a fresh
  // Date.now() on every call makes React re-render without end.
  assert.equal(/useSyncExternalStore\([\s\S]{0,80}\(\)\s*=>\s*Date\.now\(\)/.test(page), false);
  assert.match(page, /useSyncExternalStore\(subscribeClock, readClock, \(\) => 0\)/);
  assert.match(page, /function readClock\(\) \{[\s\S]*?return clockMs;/);
});
