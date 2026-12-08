import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { plainName } from "./display-name.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

test("Demo names show as the role", () => {
  assert.equal(plainName("Demo Admin", "admin"), "Admin");
  assert.equal(plainName("Demo Librarian", "librarian"), "Librarian");
  assert.equal(plainName("demo student", "student"), "Student");
  assert.equal(plainName("Demo", "teacher"), "Faculty", "Teacher is retired");
  assert.equal(plainName("Demo Staff", "staff"), "Staff");
});

test("real names are left alone", () => {
  assert.equal(plainName("Ana Reyes", "student"), "Ana Reyes");
  assert.equal(plainName("Demetrio Cruz", "librarian"), "Demetrio Cruz", "only the word Demo, not names starting with Dem");
  assert.equal(plainName("  Kerr  ", "admin"), "Kerr");
});

test("every account and borrower name read from the database goes through plainName", () => {
  const store = read("src/lib/store.ts");
  assert.match(store, /name: plainName\(row\.name, row\.role\)/);
  assert.match(store, /name: plainName\(row\.name, row\.member_type\)/);
});

test("no published logins on the public guide or README; seed scripts don't say Demo", () => {
  for (const rel of ["src/app/user-guidelines/page.tsx", "README.md"]) {
    assert.equal(/admin123|librarian123|student123/.test(read(rel)), false, `${rel} shows a password`);
  }
  for (const rel of ["scripts/seed-users.mjs", "scripts/seed-data.mjs", "scripts/auto-seed-credentials.mjs"]) {
    assert.equal(/name: ["`]Demo /.test(read(rel)), false, `${rel} still names accounts "Demo …"`);
  }
});
