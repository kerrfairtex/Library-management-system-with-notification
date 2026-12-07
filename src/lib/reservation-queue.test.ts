import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { queueGroup, queueRows, type QueueRowInput } from "./reservation-queue.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

const row = (over: Partial<QueueRowInput>): QueueRowInput => ({
  id: "x", isRequest: false, status: "pending", paused: false, title: "T", author: null,
  borrower: "B", borrowerId: null, placedAt: "2026-12-01T00:00:00Z", pickupBy: null,
  label: "", tone: "neutral", ...over,
});

test("groups: ready for pickup, requests to approve, reservations waiting", () => {
  assert.equal(queueGroup({ isRequest: true, status: "ready" }), "ready");
  assert.equal(queueGroup({ isRequest: false, status: "ready" }), "ready");
  assert.equal(queueGroup({ isRequest: true, status: "pending" }), "approve");
  assert.equal(queueGroup({ isRequest: false, status: "pending" }), "waiting");
});

test("ready first (soonest pickup deadline first), then to approve, then waiting; closed rows dropped", () => {
  const rows = queueRows(
    [
      row({ id: "wait-new", placedAt: "2026-12-05T00:00:00Z" }),
      row({ id: "wait-old", placedAt: "2026-12-01T00:00:00Z" }),
      row({ id: "ready-late", status: "ready", pickupBy: "2026-12-09T00:00:00Z" }),
      row({ id: "gone", status: "cancelled" }),
    ],
    [
      row({ id: "req", isRequest: true }),
      row({ id: "ready-soon", isRequest: true, status: "ready", pickupBy: "2026-12-07T00:00:00Z" }),
    ]
  );
  assert.deepEqual(rows.map((r) => r.id), ["ready-soon", "ready-late", "req", "wait-old", "wait-new"]);
});

test("staff page: plain actions, place in line per book, confirm before cancelling, no fixed 14 days", () => {
  const page = read("src/app/(desk)/holds/page.tsx");
  assert.match(page, /Set aside a copy/);
  assert.equal(/>\s*Fulfill\s*</.test(page), false, "no 'Fulfill' button");
  assert.match(page, /queuePositions\(holds\)/, "place in line counted per book, not the raw priority number");
  assert.match(page, /dialogs\.confirm\(/);
  assert.equal(/days: 14/.test(page), false, "lending a request uses the library's loan period");
  assert.match(page, /matchesQuery\(/);
});

test("borrowers manage reservations on My borrowed books, not a second, thinner page", () => {
  assert.match(read("src/app/(desk)/holds/page.tsx"), /router\.replace\("\/my-loans#holds"\)/);
  // My borrowed books (one menu entry) holds the reservations section.
  assert.equal(/label: "My reservations"/.test(read("src/lib/nav.ts")), false);
  assert.match(read("src/components/dashboard/PatronDashboard.tsx"), /href="\/my-loans#holds"/);
});
