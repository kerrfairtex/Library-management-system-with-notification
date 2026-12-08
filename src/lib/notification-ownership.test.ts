import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notificationAudienceFor } from "./notification-policy.ts";
import { PATRON_ROLES, PRIVILEGED_ROLES } from "./types.ts";

/** Tests the same production helper the notification and dashboard routes use. */
test("all patron roles map to the member audience", () => {
  for (const role of PATRON_ROLES) {
    assert.equal(notificationAudienceFor(role), "member", `${role} must be member-scoped`);
  }
});

test("librarian and admin map to the staff audience", () => {
  for (const role of PRIVILEGED_ROLES) {
    assert.equal(notificationAudienceFor(role), "staff", `${role} needs the staff inbox`);
  }
});

test("unknown, null and undefined roles are denied (no staff fallback)", () => {
  for (const role of ["not_a_role", "", null, undefined]) {
    assert.equal(notificationAudienceFor(role), null, `${String(role)} must fail closed`);
  }
});


// Integration coverage unavailable: route handlers require a live Supabase
// session. The assertions above exercise the real production policy helper.

test("the bell refreshes while open, its notices are links, and inboxes load a bounded list", () => {
  // run-tests.mjs rewrites quoted "*.ts" to ".js"; map back.
  const read = (rel: string) => readFileSync(join(process.env.TRAC_PROJECT_ROOT ?? process.cwd(), rel.replace(/\.js$/, ".ts")), "utf8");
  const shell = read("src/components/KohaShell.tsx");
  assert.match(shell, /const BELL_REFRESH_MS = 60_000;/);
  assert.match(shell, /setInterval\(refreshIfVisible, BELL_REFRESH_MS\)/);
  assert.match(shell, /visibilitychange/);
  assert.match(shell, /href=\{noticeLink\(n\.type, n\.audience\)\?\.href \?\? "\/notifications"\}/);
  const route = read("src/app/api/notifications/route.ts");
  assert.equal(/getNotificationsData\(/.test(route), false, "the inbox never loads the whole history");
  assert.match(route, /getRecentNotifications\(\{ kind: "staff" \}\)/);
  const store = read("src/lib/store.ts");
  const fn = store.slice(store.indexOf("export async function getRecentNotifications"));
  assert.match(fn.slice(0, 1500), /\.limit\(limits\.recent\)/);
  assert.match(fn.slice(0, 1500), /\.eq\("read", false\)[\s\S]*?\.limit\(limits\.unread\)/);
});
