import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { activeHref, navSectionsFor } from "./nav.ts";
import type { PublicUser, UserRole } from "./types.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

const as = (role: UserRole): PublicUser => ({ id: "u", name: "N", email: "n@x", role, status: "active" });
const hrefs = (role: UserRole) => navSectionsFor(as(role)).flatMap((s) => s.links.map((l) => l.href));
const headings = (role: UserRole) => navSectionsFor(as(role)).map((s) => s.heading);

test("admin-only links are admin-only", () => {
  for (const href of ["/admin-insights", "/settings"]) {
    assert.ok(hrefs("admin").includes(href), `admin sees ${href}`);
    for (const role of ["librarian", "student", "faculty", "teacher"] as const) {
      assert.equal(hrefs(role).includes(href), false, `${role} must not see ${href}`);
    }
  }
  assert.equal(headings("librarian").includes("Admin"), false, "empty section dropped");
});

test("patrons get self-service links only", () => {
  for (const role of ["student", "faculty", "teacher"] as const) {
    const links = hrefs(role);
    for (const staffOnly of ["/circulation", "/loans", "/members", "/staff", "/reports"]) {
      assert.equal(links.includes(staffOnly), false, `${role} must not see ${staffOnly}`);
    }
    assert.ok(links.includes("/my-loans"));
    assert.deepEqual(headings(role), ["My library", "Account", "Help"]);
  }
});

test("borrowers and their accounts are one menu item; staff accounts are admin-only", () => {
  const label = (role: UserRole) =>
    navSectionsFor(as(role)).flatMap((s) => s.links).find((l) => l.href === "/staff")?.label;
  assert.equal(label("librarian"), undefined, "librarians add borrowers (with sign-in) on Borrowers");
  assert.equal(label("admin"), "Staff accounts");
  for (const role of ["librarian", "admin"] as const) {
    assert.ok(hrefs(role).includes("/members"), `${role} has Borrowers`);
  }
});

test("no 'More' menu and every link has a section heading and an icon", () => {
  for (const role of ["student", "librarian", "admin"] as const) {
    for (const section of navSectionsFor(as(role))) {
      assert.ok(section.heading);
      assert.notEqual(section.heading.toLowerCase(), "more");
      for (const link of section.links) assert.ok(link.icon, link.href);
    }
  }
});

test("bookshelf link appears only when configured; signed-out users see help only", () => {
  assert.equal(hrefs("student").some((h) => h.startsWith("http")), false);
  const withShelf = navSectionsFor(as("student"), "https://shelf.example.edu");
  assert.ok(withShelf[0].links.some((l) => l.external && l.href === "https://shelf.example.edu"));
  assert.deepEqual(navSectionsFor(null).map((s) => s.heading), ["Help"]);
});

test("activeHref highlights exactly one link: the most specific match", () => {
  const links = ["/", "/circulation", "/circulation/checkout", "/holds"];
  assert.equal(activeHref("/", links), "/");
  assert.equal(activeHref("/circulation/checkout", links), "/circulation/checkout");
  assert.equal(activeHref("/circulation", links), "/circulation");
  assert.equal(activeHref("/holds", links), "/holds");
  assert.equal(activeHref("/holdsx", links), null, "prefix must end at a path segment");
  assert.equal(activeHref("/unknown", links), null);
});

test("shell: no emoji, no More menu, drawer closes on Esc and navigation, bookshelf notice in settings", () => {
  const shell = read("src/components/KohaShell.tsx");
  assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(shell), false, "no emoji icons");
  assert.equal(/>\s*More\s*</.test(shell), false);
  assert.match(shell, /from "lucide-react"/);
  assert.match(shell, /e\.key === "Escape"/);
  assert.match(shell, /const drawerOpen = drawerPath === pathname;/, "navigation closes the drawer");
  assert.equal(/Bookshelf not configured/.test(shell), false);
  assert.equal(/Daluddin/.test(shell), false, "developer names live on the About page");
  // The bookshelf is part of this app now; Settings has no stale setup notice.
  assert.equal(/NEXT_PUBLIC_SHELF_ORIGIN|Not configured/.test(read("src/app/(desk)/settings/page.tsx")), false);
  assert.match(read("src/app/(desk)/about/page.tsx"), /Daluddin/);
});

test("staff menu: no Lend a book / Return a book entries; Borrow & return stays lit on those pages", () => {
  for (const role of ["librarian", "admin"] as UserRole[]) {
    const links = hrefs(role);
    assert.equal(links.includes("/circulation/checkout"), false, `${role}: no Lend a book in the menu`);
    assert.equal(links.includes("/circulation/checkin"), false, `${role}: no Return a book in the menu`);
    assert.ok(links.includes("/circulation"), `${role}: Borrow & return is still there`);
    assert.equal(activeHref("/circulation/checkout", links), "/circulation");
    assert.equal(activeHref("/circulation/checkin", links), "/circulation");
  }
});

test("no two menu entries open the same page", () => {
  for (const role of ["student", "faculty", "teacher", "librarian", "admin"] as UserRole[]) {
    const pages = hrefs(role).map((h) => h.split("#")[0]);
    assert.equal(new Set(pages).size, pages.length, `${role}: ${pages.join(", ")}`);
  }
});

test("each thing lives in one place: fines on My fines; Borrow & return doesn't repeat the menu", () => {
  const myLoans = read("src/app/(desk)/my-loans/page.tsx");
  assert.equal(/title="Fines"/.test(myLoans), false, "no second fines list on My borrowed books");
  assert.match(myLoans, /href="\/fines"/);
  const desk = read("src/app/(desk)/circulation/page.tsx");
  for (const repeat of ['href="/holds"', 'href="/fines"', 'href="/members"', 'href="/reports"', 'href="/notifications"']) {
    assert.equal(desk.includes(repeat), false, `Borrow & return repeats the menu link ${repeat}`);
  }
});

test("the admin home links each setup page once (Setup box only, no repeat buttons)", () => {
  const home = read("src/app/(desk)/page.tsx");
  assert.equal(/href: "\/settings"|href: "\/staff#academic-setup"/.test(home), false, "no second Settings / Departments button at the top");
  const panels = read("src/components/dashboard/AdminPanels.tsx");
  assert.equal((panels.match(/href="\/settings"/g) ?? []).length, 1);
  assert.equal((panels.match(/href="\/staff#academic-setup"/g) ?? []).length, 1);
});

test("one place to add borrowers: Borrowers adds with or without sign-in; Staff accounts is staff only", () => {
  const borrowers = read("src/app/(desk)/members/page.tsx");
  assert.match(borrowers, /Can sign in to the website/);
  assert.match(borrowers, /apiJson\("\/api\/users", \{ method: "POST"/, "sign-in borrowers are made as accounts");
  assert.match(borrowers, /apiJson\("\/api\/members", \{\s*method: "POST"/, "desk-only borrowers are borrower records");
  assert.match(borrowers, /Account requests/, "requests are approved on Borrowers");
  const staff = read("src/app/(desk)/staff/page.tsx");
  assert.match(staff, /const staffRoles: UserRole\[\] = \["librarian", "admin"\]/);
  assert.equal(/AcademicFields|StudentIdField|"student"|"faculty"/.test(staff), false, "no borrower form on Staff accounts");
});
