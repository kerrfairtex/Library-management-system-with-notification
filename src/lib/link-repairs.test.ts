import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function src(rel: string): string {
  return readFileSync(
    join(process.env.TRAC_PROJECT_ROOT ?? process.cwd(), rel.replace(/\.js$/, ".ts")),
    "utf8"
  );
}

test("sitemap has no hardcoded production origin fallback", () => {
  const text = src("src/app/sitemap.ts");
  assert.match(text, /resolveDeploymentOrigin/);
  assert.equal(text.includes("trac-library-bookshelf.vercel.app"), false);
  assert.match(text, /if \(!configured\.ok\) return \[\]/);
});

test("the login card has no 3D bookshelf link (the bookshelf is the home page)", () => {
  for (const rel of ["src/app/login/page.tsx", "src/components/LoginShell.tsx"]) {
    const text = src(rel);
    assert.equal(/3D bookshelf/i.test(text.replace(/\/\/.*$/gm, "")), false, `${rel} links the bookshelf`);
    assert.equal(text.includes("trac-library-bookshelf.vercel.app"), false);
  }
});

test("no live UI link points to the nonexistent /books/new route", () => {
  for (const rel of [
    "src/app/(desk)/borrow/page.tsx",
    "src/app/(desk)/circulation/page.tsx",
  ]) {
    const text = src(rel);
    assert.equal(text.includes('href="/books/new"'), false, `${rel} has dead link`);
    assert.match(text, /href="\/books\?add=1"/);
  }
  assert.match(src("src/app/(desk)/books/page.tsx"), /get\("add"\) !== "1"/);
});

test("Render config declares the minimal health check path", () => {
  const text = readFileSync(
    join(process.env.TRAC_PROJECT_ROOT ?? process.cwd(), "render.yaml"), "utf8"
  );
  assert.match(text, /healthCheckPath: \/api\/health/);
  const health = src("src/app/api/health/route.ts");
  assert.match(health, /\{ status: "ok" \}/);
  // Only status:"ok" and a no-store header may be returned.
  const body = health.slice(health.indexOf("return NextResponse.json"));
  assert.match(body, /\{ status: "ok" \}/);
  assert.equal(/error|token|secret|supabase|database/.test(body.toLowerCase()), false);
});

test("borrower home: one search, to the same book list as the menu, near the top", () => {
  const dash = src("src/components/dashboard/PatronDashboard.tsx");
  assert.match(dash, /<form action="\/books" method="get" role="search"/);
  assert.equal(dash.includes('action="/catalog"'), false, "no second, different search");
  assert.equal(dash.includes("<QuickActions"), false, "no buttons that repeat the menu");
  assert.ok(dash.indexOf('role="search"') < dash.indexOf("<KpiRow"), "search comes before the figures");
  assert.match(src("src/app/(desk)/books/page.tsx"), /get\("q"\)/, "/books opens with the search filled in");
});

test("signed-in people on a sign-in link go where it was heading", () => {
  const proxy = src("src/proxy.ts");
  assert.match(proxy, /userId && pathname === "\/login"[\s\S]{0,200}searchParams\.get\("next"\)/);
  assert.match(proxy, /wanted\.startsWith\("\/login"\) \? "\/" : wanted/, "never back to /login itself");
});

test("desk home: main jobs at the top, fines shown once, plain wording", () => {
  const desk = src("src/components/dashboard/DeskDashboard.tsx");
  assert.ok(desk.indexOf("<ActionBar") > 0 && desk.indexOf("<ActionBar") < desk.indexOf("<KpiRow"), "Return comes before the figures");
  assert.match(desk, /href: "\/circulation\/checkin", label: "Return a book", primary: true/);
  assert.equal(desk.includes('label: "Lend a book"'), false, "lending is under Borrow & return, not on the dashboard");
  assert.equal(desk.includes("<QuickActions"), false);
  assert.equal(desk.includes('title="Fines"'), false, "fines are in the top figures, not repeated in a panel");
  assert.match(desk, /collected today/);
  assert.equal(/\bmembers? owe\b|Members with unpaid/.test(desk), false, "say borrowers, not members");
  assert.match(desk, /Check each person&apos;s school ID/);
});
