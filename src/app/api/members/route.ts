import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability } from "@/lib/authz";
import { createMember, listMembers } from "@/lib/store";
import type { MemberType } from "@/lib/types";
import { BORROWER_TYPE_PROBLEM, InputError, validateAcademicInput } from "@/lib/academic";

function parseMemberType(value: unknown): MemberType {
  if (value === "staff" || value === "student" || value === "faculty" || value === "teacher") {
    return value;
  }
  throw new Error(BORROWER_TYPE_PROBLEM);
}

export async function GET() {
  const { user, response } = await requireCapability(
    "members.read",
    "Only librarians and admins can see borrowers."
  );
  if (!user) return response;

  try {
    const members = await listMembers();
    return NextResponse.json(members);
  } catch (error) {
    return serverError("GET /api/members", error, { error: error instanceof Error ? error.message : "Couldn’t load borrowers. Try again." }, 500);
  }
}

export async function POST(request: Request) {
  const { user, response } = await requireCapability(
    "members.write",
    "Only librarians and admins can add borrowers."
  );
  if (!user) return response;

  try {
    const body = await request.json();
    const { name, email, phone, memberType, studentId, grade } = body;
    if (!name || !email || !phone) {
      return NextResponse.json({ error: "Fill in all the needed fields." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    const type = parseMemberType(memberType);
    const academicProblems = validateAcademicInput({
      memberType: type,
      studentId, departmentId: body.departmentId, courseId: body.courseId,
      yearLevel: body.yearLevel, section: body.section,
    });
    if (academicProblems.length > 0) {
      return NextResponse.json({ error: academicProblems.join(" ") }, { status: 400 });
    }
    const member = await createMember({
      name: String(name).trim(),
      email: String(email).trim(),
      phone: String(phone).trim(),
      memberType: type,
      studentId:
        studentId === undefined || studentId === null
          ? null
          : String(studentId).trim() || null,
      grade:
        grade === undefined || grade === null ? null : String(grade).trim() || null,
      departmentId:
        body.departmentId === undefined || body.departmentId === null
          ? null : String(body.departmentId).trim() || null,
      courseId:
        body.courseId === undefined || body.courseId === null
          ? null : String(body.courseId).trim() || null,
      yearLevel:
        body.yearLevel === undefined || body.yearLevel === null
          ? null : String(body.yearLevel).trim() || null,
      section:
        body.section === undefined || body.section === null
          ? null : String(body.section).trim() || null,
      userId: null,
    });
    return NextResponse.json(member, { status: 201 });
  } catch (error) {
    if (error instanceof InputError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "The borrower wasn’t added. Try again.";
    if (message === BORROWER_TYPE_PROBLEM || /required|needed|Fill in/.test(message)) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    if (message.includes("already exists")) {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    return serverError("POST /api/members", error, { error: "The borrower wasn’t added. Try again." }, 500);
  }
}
