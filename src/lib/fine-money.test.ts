import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { amountPaid, fineState, paymentProblem } from "./fine-money.ts";
import { finesSummary } from "./dashboard-stats.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

test("paid, part paid, waived and owed are told apart", () => {
  assert.equal(fineState({ amount: 50, amountOutstanding: 50 }), "owed");
  assert.equal(fineState({ amount: 50, amountOutstanding: 30 }), "part-paid");
  assert.equal(fineState({ amount: 50, amountOutstanding: 0 }), "paid");
  assert.equal(fineState({ amount: 50, amountOutstanding: 0, waivedAmount: 50 }), "waived");
  assert.equal(fineState({ amount: 50, amountOutstanding: 0, waivedAmount: 30 }), "waived", "₱20 paid, rest waived");
});

test("amount paid never includes what was waived", () => {
  assert.equal(amountPaid({ amount: 50, amountOutstanding: 0, waivedAmount: 50 }), 0);
  assert.equal(amountPaid({ amount: 50, amountOutstanding: 0, waivedAmount: 30 }), 20);
  assert.equal(amountPaid({ amount: 50, amountOutstanding: 30 }), 20);
});

test("a payment must be more than ₱0, at most what's owed, at most two decimals", () => {
  assert.equal(paymentProblem(20, 50), null);
  assert.equal(paymentProblem("50.00", 50), null);
  assert.equal(paymentProblem("12.5", 50), null);
  assert.match(paymentProblem(-10, 50)!, /more than ₱0/, "a negative payment used to raise the fine");
  assert.match(paymentProblem(0, 50)!, /more than ₱0/);
  assert.match(paymentProblem(60, 50)!, /more than the ₱50\.00 still owed/);
  assert.match(paymentProblem("abc", 50)!, /Enter the amount/);
  assert.match(paymentProblem(undefined, 50)!, /Enter the amount/);
  assert.match(paymentProblem(1.234, 50)!, /two numbers after the dot/);
});

test("'collected today' counts payments, not waived fines", () => {
  const now = new Date();
  const today = now.toISOString();
  const s = finesSummary(
    [
      { memberId: "a", amount: 50, amountOutstanding: 0, paidAt: today, waivedAmount: 50 },
      { memberId: "b", amount: 40, amountOutstanding: 0, paidAt: today, waivedAmount: 0 },
      { memberId: "c", amount: 30, amountOutstanding: 0, paidAt: today, waivedAmount: 10 },
    ],
    now
  );
  assert.equal(s.paidToday, 60);
});

test("waiving is recorded as a waiver; the API refuses bad payments with a clear message", () => {
  const store = read("src/lib/store.ts");
  assert.match(store, /waived_amount:/);
  assert.match(store, /paymentProblem\(amount, owed\)/);
  const route = read("src/app/api/fines/[id]/route.ts");
  assert.match(route, /error instanceof InputError/);
  assert.match(route, /forgiveFine\(id, \{ by: user\.id, reason \}\)/);
  const sql = read("supabase/migrations/20261209_fine_waivers.sql");
  assert.match(sql, /NOT EXECUTED/);
  assert.match(sql, /SHARED PROJECT GUARD/);
  assert.match(sql, /add column if not exists waived_amount/);
});

test("fines page: part payments, waive asks for a reason, filters and search", () => {
  const page = read("src/app/(desk)/fines/page.tsx");
  assert.match(page, /Take payment/);
  assert.equal(/Mark paid/.test(page), false);
  assert.match(page, /label: "Reason for removing it"/);
  assert.match(page, /matchesQuery\(/);
  assert.match(page, /Collected today/);
});
