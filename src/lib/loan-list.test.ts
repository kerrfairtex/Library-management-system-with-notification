import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dueHint, loanFilterFromQuery, matchesQuery } from "./loan-list.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

test("due hints count days in plain words, never '1 days'", () => {
  assert.equal(dueHint(0), "Due today");
  assert.equal(dueHint(1), "1 day left");
  assert.equal(dueHint(3), "3 days left");
  assert.equal(dueHint(-1), "1 day overdue");
  assert.equal(dueHint(-4), "4 days overdue");
});

test("links from other pages open the right filter", () => {
  assert.equal(loanFilterFromQuery("overdue"), "overdue");
  assert.equal(loanFilterFromQuery("active"), "active");
  assert.equal(loanFilterFromQuery("renew"), "active", "Extend a due date shows books still out");
  assert.equal(loanFilterFromQuery("returned"), "returned");
  assert.equal(loanFilterFromQuery(null), "all");
  assert.equal(loanFilterFromQuery("nonsense"), "all");
});

test("search matches book or borrower, any case", () => {
  assert.equal(matchesQuery("", "x"), true);
  assert.equal(matchesQuery("ana", "Programming", "Ana Reyes"), true);
  assert.equal(matchesQuery("2024-0012", "Programming", "Ana", "2024-0012"), true);
  assert.equal(matchesQuery("zzz", "Programming", null), false);
});

test("desk page: reads ?filter, has search and counts, lends on the real Lend a book page", () => {
  const page = read("src/app/(desk)/loans/page.tsx");
  assert.match(page, /loanFilterFromQuery\(/);
  assert.match(page, /matchesQuery\(/);
  assert.match(page, /href="\/circulation\/checkout"/, "one lending form, with the borrowing rules");
  assert.equal(page.includes("<Modal"), false, "no second, simpler lending form");
  assert.equal(/days overdue` : due === 0/.test(page), false, "uses dueHint");
});

test("borrower page: books still out apart from returned ones, with due hints", () => {
  const page = read("src/app/(desk)/my-loans/page.tsx");
  assert.match(page, /title="Returned books"/);
  assert.match(page, /\{open\.map\(/, "Books I have lists only books still out");
  assert.match(page, /dueHint\(/);
  assert.equal(/next member in line/.test(page), false);
});

test("Borrowed books: 'Out now' matches 'Books out now', Check in wording, a message after each action", () => {
  const page = read("src/app/(desk)/loans/page.tsx");
  assert.match(page, /\["active", "Out now"\]/);
  assert.match(page, /filter === "active"\s*\?\s*searched\.filter\(\(loan\) => loan\.status !== "returned"\)/, "overdue books are out too");
  assert.match(page, />\s*Check in\s*</);
  assert.equal(/>\s*Return\s*</.test(page), false);
  assert.match(page, /It’s now due/);
});

test("Borrow & return has only Check out and Check in; nothing that repeats another page", () => {
  const desk = read("src/app/(desk)/circulation/page.tsx");
  assert.match(desk, /href="\/circulation\/checkout"/);
  assert.match(desk, /href="\/circulation\/checkin"/);
  for (const repeat of ['href="/loans', 'href="/books', "Quick add book", "Extend due date", "Books out now", "Overdue books"]) {
    assert.equal(desk.includes(repeat), false, `Borrow & return repeats: ${repeat}`);
  }
});
