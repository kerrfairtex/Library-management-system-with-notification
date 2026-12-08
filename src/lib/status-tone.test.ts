import test from "node:test";
import assert from "node:assert/strict";
import { statusLabel, statusTone } from "./status-tone.ts";

test("a pending request is a warning, not an error", () => {
  assert.equal(statusTone("pending"), "warn");
  assert.equal(statusTone("rejected"), "danger");
  assert.equal(statusTone("ready"), "ok");
});

test("every loan state has a tone, including active", () => {
  assert.equal(statusTone("active"), "info");
  assert.equal(statusTone("overdue"), "danger");
  assert.equal(statusTone("returned"), "neutral");
});

test("unknown or missing statuses fall back to neutral", () => {
  assert.equal(statusTone("something_new"), "neutral");
  assert.equal(statusTone(undefined), "neutral");
});

test("labels are sentence case without underscores", () => {
  assert.equal(statusLabel("not_for_loan"), "Library use only");
  assert.equal(statusLabel("pending"), "Pending");
  assert.equal(statusLabel("active"), "Borrowed");
  assert.equal(statusLabel(null), "Unknown");
});

test("notice badges and fine types never show internal codes", () => {
  assert.equal(statusLabel("hold_ready"), "Reserved book ready");
  assert.equal(statusLabel("member_added"), "New borrower");
  assert.equal(statusLabel("renewed"), "Due date extended");
  assert.equal(statusLabel("expired"), "Not picked up");
  assert.equal(statusLabel("manual_invoice"), "Other fee");
  assert.equal(statusLabel("forgive"), "Removed");
  for (const code of ["overdue", "hold_ready", "hold_expiring", "hold_expired", "pending_approval", "due_soon", "returned",
    "renewed", "checked_out", "book_added", "member_added", "low_stock", "borrow_request_submitted",
    "borrow_request_approved", "borrow_request_rejected", "lost", "damaged", "manual_invoice", "credit", "forgive"]) {
    assert.doesNotMatch(statusLabel(code), /\b(hold|member|renew|invoice|forgive|loan|stock)\b/i, code);
  }
});

test("the retired Teacher type never shows as 'Teacher'", () => {
  assert.equal(statusLabel("teacher"), "Faculty");
});
