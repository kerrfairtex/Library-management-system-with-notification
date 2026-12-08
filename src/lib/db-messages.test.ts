import test from "node:test";
import assert from "node:assert/strict";
import { plainDbError, plainDbMessage } from "./db-messages.ts";

test("database refusals are shown in plain words", () => {
  assert.equal(plainDbMessage("Member already has the maximum of 3 active loans."), "This borrower already has the most books allowed (3).");
  assert.match(plainDbMessage("No copies available.") ?? "", /No copies of this book are on the shelf/);
  assert.match(plainDbMessage("Member is inactive.") ?? "", /turned off/);
  assert.equal(plainDbMessage("Loan already returned."), "This book was already returned.");
  assert.equal(plainDbMessage("Loan period must be between 1 and 60 days."), "Days to borrow must be from 1 to 60.");
  assert.equal(plainDbMessage("Renewal limit reached: this loan has been renewed 2 times, the most allowed for student."), "All extensions for this book are used up. It must be returned by the due date.");
  assert.equal(plainDbMessage("Incomplete student profile: course, section"), "Some student details are missing: course, section");
});

test("unknown messages pass through; empty ones get the fallback", () => {
  assert.equal(plainDbMessage("This copy is set aside for someone else."), null);
  assert.equal(plainDbError("This copy is set aside for someone else.", "x"), "This copy is set aside for someone else.");
  assert.equal(plainDbError("", "Couldn't check out the book."), "Couldn't check out the book.");
});

test("no plain message uses loan, member or patron", () => {
  for (const raw of ["Member already has the maximum of 3 active loans.", "Member is inactive.", "Member not found.", "Loan not found.", "Linked student member profile is missing."]) {
    assert.doesNotMatch(plainDbMessage(raw) ?? "", /\b(loans?|members?|patrons?)\b/i, raw);
  }
});
