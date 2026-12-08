import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { canAccess, isPatron } from "./permissions.ts";
import {
  InputError,
  YEAR_LEVELS,
  academicReferenceProblems,
  coursesForDepartment,
  validateAcademicInput,
} from "./academic.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
// run-tests.mjs rewrites quoted "*.ts" to ".js"; map back (see deploy-readiness.test.ts).
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");
function walk(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) return walk(rel);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [rel] : [];
  });
}

// ── Roles ───────────────────────────────────────────────────────────────────
const PATRONS = ["student", "faculty", "teacher"] as const;

test("every patron role is a patron; staff roles are not", () => {
  for (const r of PATRONS) assert.equal(isPatron(r), true, r);
  assert.equal(isPatron("librarian"), false);
  assert.equal(isPatron("admin"), false);
  assert.equal(isPatron(null), false);
  assert.equal(isPatron({ role: "faculty" }), true);
});

test("patron roles share self-service capabilities and nothing more", () => {
  for (const r of PATRONS) {
    assert.equal(canAccess(r, "holds.place"), true, `${r} holds.place`);
    assert.equal(canAccess(r, "loans.request"), true, `${r} loans.request`);
    assert.equal(canAccess(r, "loans.manage"), false, `${r} loans.manage`);
    assert.equal(canAccess(r, "members.read"), false, `${r} members.read`);
  }
});

test("no API route scopes patrons with role === 'student' (faculty/teacher/community leak)", () => {
  for (const file of walk("src/app/api")) {
    const text = read(file);
    assert.equal(
      /user\.role\s*(===|!==)\s*"student"/.test(text),
      false,
      `${file} must use isPatron(user) instead of a student-only check`
    );
  }
});

test("holds: patrons are pinned to their own member; non-staff non-patrons are refused", () => {
  const holds = read("src/app/api/holds/route.ts");
  assert.match(holds, /if \(isPatron\(user\)\)[\s\S]*?query\.eq\("member_id"/);
  assert.match(holds, /else if \(!canAccess\(user, "loans\.manage"\)\)/);
  // POST: a patron's memberId comes from the session, never the body.
  const post = holds.slice(holds.indexOf("export async function POST"), holds.indexOf("export async function PATCH"));
  assert.match(post, /if \(patron\) \{[\s\S]*?memberId = me\.id;/);
  assert.match(post, /!patron && !canAccess\(user, "loans\.manage"\)/);
});

test("fines, borrow requests, nav and home use the patron check", () => {
  assert.match(read("src/app/api/fines/route.ts"), /if \(isPatron\(user\)\)[\s\S]*getMemberByUser\(user\)/);
  const br = read("src/app/api/borrow-requests/route.ts");
  assert.match(br, /if \(!isPatron\(user\)\)/);
  assert.match(read("src/components/KohaShell.tsx"), /const isStudent = isPatron\(user\)/);
  assert.match(read("src/app/(desk)/page.tsx"), /const isStudent = isPatron\(user\)/);
});

// ── Academic validation ─────────────────────────────────────────────────────
const D1 = "11111111-1111-4111-8111-111111111111";
const D2 = "22222222-2222-4222-8222-222222222222";
const C1 = "33333333-3333-4333-8333-333333333333";

const goodStudent = {
  memberType: "student" as const,
  studentId: "2024-00123",
  departmentId: D1,
  courseId: C1,
  yearLevel: "1st Year",
  section: "A",
};

test("valid student passes; non-students skip academic rules", () => {
  assert.deepEqual(validateAcademicInput(goodStudent), []);
  // Faculty skip course/year/section rules but still need their ID number.
  assert.deepEqual(validateAcademicInput({ memberType: "faculty", studentId: "EMP-001", yearLevel: "nope" }), []);
});

test("student fields are validated server-side", () => {
  const p = (o: Partial<typeof goodStudent>) => validateAcademicInput({ ...goodStudent, ...o }).join(" ");
  assert.match(p({ yearLevel: "9th Year" }), /Year level must be one of/);
  assert.match(p({ section: "<script>" }), /Section must be short/);
  assert.match(p({ studentId: "x" }), /Student ID Number must be 3 to 30/);
  assert.match(p({ studentId: "bad id with spaces" }), /Student ID Number must be 3 to 30/);
  assert.match(p({ departmentId: "ICS" }), /department from the list/);
  assert.match(p({ courseId: "" }), /Course is needed for a student account/);
  for (const y of YEAR_LEVELS) assert.equal(p({ yearLevel: y }), "");
  assert.equal(p({ section: "BSIT-1A" }), "");
});

const dept = (id: string, code: string, active = true) => ({ id, code, active });
const course = (departmentId: string | null, active = true) => ({ id: C1, code: "BSIT", active, departmentId });

test("course must belong to the chosen department when it has one", () => {
  const chosen = { departmentId: D1, courseId: C1 };
  assert.deepEqual(academicReferenceProblems(chosen, { department: dept(D1, "ICS"), course: course(D1) }), []);
  assert.deepEqual(academicReferenceProblems(chosen, { department: dept(D1, "ICS"), course: course(null) }), [], "unmapped course is shared");
  assert.deepEqual(
    academicReferenceProblems(chosen, { department: dept(D1, "IAS"), course: course(D2) }, undefined, () => "ICS"),
    ["Course BSIT belongs to department ICS, not IAS."]
  );
});

test("missing or newly-chosen inactive references are rejected; unchanged inactive is allowed", () => {
  const chosen = { departmentId: D1, courseId: C1 };
  assert.deepEqual(academicReferenceProblems(chosen, { department: null, course: null }), [
    "That department is no longer in the list. Choose another.",
    "That course is no longer in the list. Choose another.",
  ]);
  assert.deepEqual(
    academicReferenceProblems(chosen, { department: dept(D1, "ICS", false), course: course(D1, false) }),
    ["Department ICS is turned off.", "Course BSIT is turned off."]
  );
  assert.deepEqual(
    academicReferenceProblems(chosen, { department: dept(D1, "ICS", false), course: course(D1, false) }, chosen),
    [],
    "editing a historical record must not force a new department/course"
  );
});

test("forms only offer courses of the chosen department (plus shared ones)", () => {
  const courses = [
    { id: "a", departmentId: D1 },
    { id: "b", departmentId: D2 },
    { id: "c", departmentId: null },
  ];
  assert.deepEqual(coursesForDepartment(courses, D1).map((c) => c.id), ["a", "c"]);
  assert.deepEqual(coursesForDepartment(courses, "").map((c) => c.id), ["a", "b", "c"]);
});

test("InputError carries an HTTP status", () => {
  assert.equal(new InputError("x").status, 400);
  assert.equal(new InputError("x", 409).status, 409);
});

// ── Admin adds a student ────────────────────────────────────────────────────
test("POST /api/users validates a student's academic fields (was skipped)", () => {
  const route = read("src/app/api/users/route.ts");
  assert.match(route, /memberType: role === "librarian" \|\| role === "admin" \? "staff" : role/);
  assert.match(route, /error instanceof InputError/);
});

test("createStaff checks everything before writing the account", () => {
  const store = read("src/lib/store.ts");
  const fn = store.slice(store.indexOf("export async function createStaff"), store.indexOf("export async function updateStaff"));
  const insertAt = fn.indexOf('.from("users").insert(row)');
  for (const check of ["assertAcademicReferences(academic)", "assertIdNumberFree(", "already has another account"]) {
    const at = fn.indexOf(check);
    assert.ok(at > 0 && at < insertAt, `${check} must run before the users insert`);
  }
  // An existing desk-registered member gets the role's category and the academic profile.
  assert.match(fn, /\.update\(memberFields\)[\s\S]*?\.is\("user_id", null\)/);
  assert.match(fn, /member_type: memberType/);
});

test("member edits cannot desync a linked login account", () => {
  const store = read("src/lib/store.ts");
  const fn = store.slice(store.indexOf("export async function updateMember"), store.indexOf("export async function deleteMember"));
  assert.match(fn, /if \(current\.userId\)[\s\S]*Change the account type in User accounts/);
  assert.match(fn, /can’t be changed here/);
  assert.match(fn, /assertAcademicReferences\(/);
});

test("admin master-data API is admin-only for writes and never deletes", () => {
  const api = read("src/app/api/academic/route.ts");
  assert.equal((api.match(/requireAdmin\(\)/g) ?? []).length, 2, "POST and PATCH require admin");
  assert.equal(/export async function DELETE/.test(api), false);
  assert.match(read("supabase/migrations/20261120_course_department.sql"), /add column if not exists department_id uuid/);
});

test("published demo and common passwords are refused everywhere a password is set", async () => {
  const { describePasswordProblem } = await import("./staff-rules.ts");
  for (const pw of ["admin123", "Admin123", "student123", "librarian123", "password123", "aaaaaaaa"]) {
    assert.match(describePasswordProblem(pw) ?? "", /too easy to guess/, pw);
  }
  assert.match(describePasswordProblem("short") ?? "", /at least 8/);
  assert.equal(describePasswordProblem("Tr4c-Library-2026"), null);
  assert.match(read("src/app/api/auth/reset-password/route.ts"), /describePasswordProblem\(newPassword\)/);
});

// ── Structured academic form (department → course → year level) ─────────────
test("year levels follow the program length; Irregular/Graduate Student always offered", async () => {
  const { yearLevelsForProgram, isValidProgramYears } = await import("./academic.ts");
  assert.deepEqual(yearLevelsForProgram(4), ["1st Year", "2nd Year", "3rd Year", "4th Year", "Irregular", "Graduate Student"]);
  assert.equal(yearLevelsForProgram(5).includes("5th Year"), true);
  assert.equal(yearLevelsForProgram(5).includes("6th Year"), false);
  assert.equal(yearLevelsForProgram(null).includes("6th Year"), true, "length not set → all years");
  assert.equal(yearLevelsForProgram(99).length, 8, "invalid length falls back to all");
  assert.equal(isValidProgramYears(4), true);
  assert.equal(isValidProgramYears(null), true);
  for (const bad of [0, 7, 4.5, "4"]) assert.equal(isValidProgramYears(bad), false, String(bad));
});

test("server rejects a year level beyond the course's program length", () => {
  const c = { id: C1, code: "BSIT", active: true, departmentId: D1, programYears: 4 };
  const d = { id: D1, code: "CIT", active: true };
  assert.deepEqual(academicReferenceProblems({ departmentId: D1, courseId: C1, yearLevel: "4th Year" }, { department: d, course: c }), []);
  assert.deepEqual(academicReferenceProblems({ departmentId: D1, courseId: C1, yearLevel: "Irregular" }, { department: d, course: c }), []);
  assert.deepEqual(
    academicReferenceProblems({ departmentId: D1, courseId: C1, yearLevel: "5th Year" }, { department: d, course: c }),
    ["BSIT has only 4 years, so 5th Year can’t be chosen."]
  );
});

test("student year levels: 1st-6th, Irregular, Graduate Student", () => {
  const p = (yearLevel: string) => validateAcademicInput({ ...goodStudent, yearLevel }).join(" ");
  for (const y of ["6th Year", "Irregular", "Graduate Student"]) assert.equal(p(y), "", y);
  assert.match(p("Not Applicable"), /Year level must be one of/, "students always have a year level");
});

test("faculty and teachers may record a department; it is shape-checked", () => {
  assert.deepEqual(validateAcademicInput({ memberType: "faculty", studentId: "EMP-001", departmentId: D1 }), []);
  assert.deepEqual(validateAcademicInput({ memberType: "faculty", studentId: "EMP-001" }), [], "department optional for faculty");
  assert.match(validateAcademicInput({ memberType: "teacher", departmentId: "CIT" }).join(), /department from the list/);
  const store = read("src/lib/store.ts");
  assert.match(store, /const hasDepartment = DEPARTMENT_MEMBER_TYPES\.includes/);
});

test("faculty is a valid account role in fresh installs and in the migration", () => {
  const six = /check \(role in \('student', ?'faculty', ?'teacher', ?'community', ?'librarian', ?'admin'\)\)/;
  assert.match(read("supabase/migrations/20261117_academic_user_management_up.sql"), six);
  const five = /check \(role in \('student', ?'faculty', ?'teacher', ?'librarian', ?'admin'\)\)/;
  assert.match(read("supabase/schema.sql"), five, "fresh installs have no community role");
  assert.match(read("supabase/migrations/20261206_remove_community.sql"), five);
});

test("removing community stops instead of touching accounts that still use it", () => {
  const sql = read("supabase/migrations/20261206_remove_community.sql");
  assert.match(sql, /raise exception/);
  assert.doesNotMatch(sql, /update public\.(users|members)/, "never rewrites people's accounts");
  assert.doesNotMatch(sql, /delete from public\.(users|members)/, "never deletes people");
});

test("suggested catalog seed is optional, inactive and never overwrites", () => {
  const seed = read("supabase/seeds/suggested_academic_catalog.sql");
  assert.equal(/,\s*true\)/.test(seed), false, "no row may be inserted active");
  assert.equal((seed.match(/on conflict \(code\) do nothing/g) ?? []).length, 2);
  assert.equal(/\bupdate\b|\bdelete\b/i.test(seed.replace(/--.*$/gm, "")), false);
  assert.match(read("supabase/migrations/20261120_course_department.sql"), /program_years between 1 and 6/);
});

test("both admin forms use the shared cascading academic fields", () => {
  for (const page of ["src/app/(desk)/staff/page.tsx", "src/app/(desk)/members/page.tsx"]) {
    const text = read(page);
    assert.match(text, /<AcademicFields mode="student"/, page);
    assert.match(text, /<AcademicFields mode="department"/, page);
    assert.match(text, /<StudentIdField/, page);
  }
  const fields = read("src/components/AcademicFields.tsx");
  assert.match(fields, /disabled=\{!value\.departmentId\}/);
  assert.match(fields, /yearLevelsForProgram\(course\?\.programYears\)/);
});

// ── ID numbers per patron type (members.student_id) ─────────────────────────
test("ID number is required for student, faculty and teacher", async () => {
  const { idNumberLabel } = await import("./academic.ts");
  assert.match(validateAcademicInput({ memberType: "faculty" }).join(), /Employee\/Faculty ID is needed/);
  assert.match(validateAcademicInput({ memberType: "teacher", studentId: "   " }).join(), /Employee\/Faculty ID is needed/);
  assert.deepEqual(validateAcademicInput({ memberType: "staff", studentId: "anything goes" }), [], "staff carry no ID");
  assert.equal(idNumberLabel("student"), "Student ID");
  assert.equal(idNumberLabel("teacher"), "Employee/Faculty ID");
});

test("ID numbers are trimmed text: leading zeros survive, never coerced", async () => {
  const { normalizeIdNumber } = await import("./academic.ts");
  assert.equal(normalizeIdNumber("  00125 "), "00125");
  assert.equal(normalizeIdNumber("   "), null);
  assert.equal(normalizeIdNumber(null), null);
});

test("duplicate ID is per member type and ignores case/spaces", async () => {
  const { hasIdNumberConflict, duplicateIdNumberMessage } = await import("./academic.ts");
  const rows = [{ id: "m1", memberType: "student" as const, idNumber: "2026-00125" }];
  assert.equal(hasIdNumberConflict(rows, { memberType: "student", idNumber: " 2026-00125 " }), true);
  assert.equal(hasIdNumberConflict(rows, { memberType: "student", idNumber: "2026-00125", exceptMemberId: "m1" }), false, "editing yourself");
  assert.equal(hasIdNumberConflict(rows, { memberType: "faculty", idNumber: "2026-00125" }), false, "same ID, other type");
  const caseRows = [{ id: "m2", memberType: "faculty" as const, idNumber: "EMP-7" }];
  assert.equal(hasIdNumberConflict(caseRows, { memberType: "faculty", idNumber: "emp-7" }), true);
  assert.equal(duplicateIdNumberMessage("faculty"), "A faculty with this ID number already exists.");
});

test("per-type ID index migration checks duplicates before swapping indexes", () => {
  const up = read("supabase/migrations/20261121_member_id_per_type.sql");
  assert.match(up, /raise exception 'Duplicate ID numbers/);
  assert.match(up, /on public\.members \(member_type, lower\(btrim\(student_id\)\)\)/);
  assert.ok(up.indexOf("raise exception") < up.indexOf("drop index if exists public.members_student_id_unique"));
  assert.match(read("supabase/migrations/20261121_member_id_per_type_down.sql"), /create unique index if not exists members_student_id_unique/);
  assert.match(read("supabase/schema.sql"), /members_type_id_number_unique/);
});

test("member type changes are blocked while loans are open, on both paths", async () => {
  const { describeOpenLoansTypeChangeProblem } = await import("./staff-rules.ts");
  assert.equal(describeOpenLoansTypeChangeProblem(0), null);
  assert.equal(
    describeOpenLoansTypeChangeProblem(1),
    "This borrower still has 1 borrowed book. Check it in before changing their account type."
  );
  const store = read("src/lib/store.ts");
  const update = store.slice(store.indexOf("export async function updateMember"), store.indexOf("export async function deleteMember"));
  assert.match(update, /if \(nextType !== current\.memberType\)[\s\S]*?countOpenLoansForMember\(id\)[\s\S]*?InputError\(problem, 409\)/);
  assert.match(read("src/app/api/users/[id]/route.ts"), /countOpenLoans: \(\) => countOpenLoansForUser\(id\)/);
});

test("optional phone on new patron accounts is validated and saved to the member", async () => {
  const { describePhoneProblem, normalizePhone } = await import("./staff-rules.ts");
  assert.equal(describePhoneProblem(""), null, "optional");
  assert.equal(describePhoneProblem("0917 123 4567"), null);
  assert.equal(describePhoneProblem("+63 (2) 8123-4567"), null);
  assert.match(describePhoneProblem("call me") ?? "", /7 to 20 numbers/);
  assert.match(describePhoneProblem("12-34") ?? "", /7 to 20 numbers/);
  assert.equal(normalizePhone("  0917  "), "0917");
  const users = read("src/app/api/users/route.ts");
  assert.match(users, /describePhoneProblem\(body\.phone\)/);
  assert.match(users, /phone: normalizePhone\(body\.phone\)/);
  assert.match(read("src/lib/store.ts"), /\.\.\.\(input\.phone \? \{ phone: input\.phone \} : \{\}\)/);
  assert.match(read("src/app/(desk)/staff/page.tsx"), /htmlFor="phone">Phone \(optional\)/);
});
