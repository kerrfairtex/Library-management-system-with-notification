import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isRequestableRole, parseAccountRequest, requestNotice } from "./account-request.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
// The test runner rewrites ".ts" in strings to ".js"; read the original source.
const real = (rel: string) => join(ROOT, rel.replace(/\.js$/, ".ts"));
const read = (rel: string) => readFileSync(real(rel), "utf8");

const good = {
  role: "student",
  name: "  Ana Reyes ",
  email: "Ana@Example.com",
  studentId: "2024-0012",
  departmentId: "d1",
  courseId: "c1",
  yearLevel: "1",
  section: "A",
  password: "shelf-river-42",
  confirmPassword: "shelf-river-42",
};

test("a complete request is cleaned up", () => {
  const r = parseAccountRequest(good);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.input.name, "Ana Reyes");
  assert.equal(r.input.email, "ana@example.com");
  assert.equal(r.input.academic.studentId, "2024-0012");
});

test("only students and faculty can request an account: never staff, no new teachers", () => {
  assert.equal(isRequestableRole("student"), true);
  assert.equal(isRequestableRole("faculty"), true);
  for (const role of ["teacher", "librarian", "admin", "", undefined]) {
    assert.equal(isRequestableRole(role), false);
    assert.equal(parseAccountRequest({ ...good, role }).ok, false);
  }
});

test("an ID number is required, so the desk can check the school ID", () => {
  const r = parseAccountRequest({ ...good, studentId: " " });
  assert.deepEqual(r, { ok: false, error: "Enter your student ID number." });
  const t = parseAccountRequest({ ...good, role: "faculty", studentId: "" });
  assert.deepEqual(t, { ok: false, error: "Enter your employee ID number." });
});

test("weak or mismatched passwords are refused", () => {
  assert.equal(parseAccountRequest({ ...good, password: "short", confirmPassword: "short" }).ok, false);
  assert.equal(parseAccountRequest({ ...good, password: "password123", confirmPassword: "password123" }).ok, false);
  assert.deepEqual(parseAccountRequest({ ...good, confirmPassword: "other-pass-99" }), {
    ok: false,
    error: "The two passwords don't match.",
  });
});

test("the hidden website field marks a bot", () => {
  const r = parseAccountRequest({ ...good, website: "http://spam.example" });
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.bot, true);
});

test("faculty don't carry course, year or section", () => {
  const r = parseAccountRequest({ ...good, role: "faculty" });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.input.academic.courseId, null);
  assert.equal(r.input.academic.yearLevel, null);
  assert.equal(r.input.academic.departmentId, "d1");
});

test("the librarian notice names the ID to check", () => {
  const n = requestNotice({ name: "Ana", email: "a@x.com", role: "student", studentId: "2024-1" });
  assert.match(n.message, /ID number 2024-1/);
  assert.match(n.message, /Check their school ID at the desk/);
});

test("Google sign-in is gone; account requests take its place", () => {
  assert.equal(existsSync(real("src/app/api/auth/google/route.ts")), false);
  assert.equal(existsSync(join(ROOT, "src/app/auth/callback/page.tsx")), false);
  const login = read("src/app/login/page.tsx");
  assert.doesNotMatch(login, /google/i);
  assert.match(login, /\/request-account/);
  const proxy = read("src/proxy.ts");
  assert.match(proxy, /"\/request-account"/);
  assert.match(proxy, /"\/api\/account-requests"/);
  assert.doesNotMatch(proxy, /auth\/google|auth\/callback/);
});

test("a request is saved as a pending account, never active", () => {
  const route = read("src/app/api/account-requests/route.ts");
  assert.match(route, /status:\s*"pending"/);
  assert.doesNotMatch(route, /status:\s*"active"/);
});

test("sign-in checks the password before saying an account is waiting", () => {
  const route = read("src/app/api/auth/login/route.ts");
  const password = route.indexOf("authenticateUser(email, password)");
  const waiting = route.indexOf('user.status !== "active"');
  assert.ok(password > 0 && waiting > password, "approval is checked only after a correct password");
  assert.doesNotMatch(route, /isAccountPending/, "no approval answer for an unknown email");
});

test("the 3D bookshelf is the public home page, with Sign up beside Sign in", () => {
  const proxy = read("src/proxy.ts");
  assert.match(proxy, /!userId && pathname === "\/"[\s\S]{0,160}pathname = "\/shelf"[\s\S]{0,60}NextResponse\.rewrite\(shelf\)/);
  const shelf = read("src/app/shelf/ProgressLibrary.tsx");
  assert.match(shelf, /signUpHref=\{`\$\{libraryOrigin\}\/request-account`\}/);
  assert.match(shelf, /collegeLogoSrc="\/brand\/trac-logo-192\.png"/);
  const header = read("src/app/shelf/ShelfHeader.tsx");
  assert.match(header, />\s*Sign up\s*</);
  assert.match(proxy, /!userId && pathname === "\/shelf"[\s\S]{0,120}redirect\(new URL\("\/"/, "visitors on /shelf go to the one public address");
  assert.doesNotMatch(read("src/app/sitemap.ts"), /\/shelf/, "the sitemap lists the bookshelf once, as /");
});

test("bookshelf links stay on this site, never the old Render copy", () => {
  const shelf = read("src/app/shelf/ProgressLibrary.tsx");
  assert.match(shelf, /const libraryOrigin = "";/);
  const config = read("src/app/shelf/site-config.ts");
  assert.doesNotMatch(config, /NEXT_PUBLIC_LIBRARY_ORIGIN/);
});

test("account requests on Borrowers: approve turns the borrower on, reject leaves nothing behind", () => {
  const page = readFileSync(join(process.env.TRAC_PROJECT_ROOT ?? process.cwd(), "src/app/(desk)/members/page.tsx".replace(/\.js$/, ".ts")), "utf8");
  const approve = page.slice(page.indexOf("async function approveRequest"), page.indexOf("async function rejectRequest"));
  assert.match(approve, /status: "active"/);
  assert.match(approve, /if \(record && !record\.active\)[\s\S]*?active: true/, "faculty approval must turn the borrower record on too");
  const reject = page.slice(page.indexOf("async function rejectRequest"), page.indexOf("async function onDelete"));
  assert.ok(reject.indexOf("/api/members/") < reject.indexOf("/api/users/"), "borrower record removed before the account");
  assert.match(page, /Waiting for approval/);
  const form = readFileSync(join(process.env.TRAC_PROJECT_ROOT ?? process.cwd(), "src/app/request-account/page.tsx".replace(/\.js$/, ".ts")), "utf8");
  assert.equal(/You can still send the request; the librarian adds it at the desk/.test(form), false, "students can't send without school details");
});
