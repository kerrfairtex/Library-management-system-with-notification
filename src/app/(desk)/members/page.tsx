"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { canAccess, isPatron, roleLabel } from "@/lib/permissions";
import type { Member, MemberType, PublicUser } from "@/lib/types";
import { apiJson, useApi } from "@/lib/hooks";
import { AcademicFields, StudentIdField, type AcademicMaster } from "@/components/AcademicFields";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { formatDate } from "@/lib/utils";
import { MIN_PASSWORD_LENGTH } from "@/lib/staff-rules";
import { YEAR_LEVELS, coursesForDepartment } from "@/lib/academic";
import { filterMembers, membersToCsv } from "@/lib/member-export";
import { Badge, Button, Card, EmptyState, ErrorState, Modal, PageHeader, Table, useDialogs } from "@/components/ui";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  memberType: "student" as MemberType,
  studentId: "",
  grade: "",
  departmentId: "",
  courseId: "",
  yearLevel: "",
  section: "",
  /** New borrowers only: also make a sign-in account (student/faculty). */
  canSignIn: true,
  password: "",
};

/** Borrower types that can have a sign-in account. School staff can't. */
const canHaveSignIn = (type: MemberType) => type === "student" || type === "faculty";


const typeFilters: Array<"all" | MemberType> = ["all", "student", "faculty", "staff"];

function typeLabel(type: MemberType): string {
  if (type === "student") return "Student";
  if (type === "staff") return "Staff";
  // Teacher accounts are retired; any old record shows as Faculty.
  return "Faculty";
}

export default function MembersPage() {
  const { session: me } = useDeskSession();
  const { data, loading, error, reload } = useApi<Member[]>("/api/members");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | MemberType>("all");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const dialogs = useDialogs();
  const [master, setMaster] = useState<AcademicMaster>({ departments: [], courses: [] });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/academic")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data && !cancelled) setMaster(data); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const canManageMembers = canAccess(me?.user, "members.write");
  // Deleting a member is admin-only; librarians register and edit patrons.
  const canDeleteMembers = canAccess(me?.user, "staff.manage");
  const canViewMembers = canAccess(me?.user, "members.read");
  const isAdmin = me?.user?.role === "admin";

  // Account requests (people who asked for an account on the website) are
  // approved here, next to the borrower records they belong to.
  const usersApi = useApi<PublicUser[]>(canManageMembers ? "/api/users" : null);
  const requests = useMemo(
    () => (usersApi.data ?? []).filter((u) => u.status === "pending" && isPatron(u)),
    [usersApi.data]
  );
  const waitingAccountIds = useMemo(() => new Set(requests.map((r) => r.id)), [requests]);

  // Deep link from the completeness audit: /members?edit=<memberId>.
  // Open the matching record once the list is loaded. State updates happen
  // in a microtask, never synchronously in the effect body.
  useEffect(() => {
    if (typeof window === "undefined" || !data || !canManageMembers) return;
    const editId = new URLSearchParams(window.location.search).get("edit");
    if (!editId) return;
    const target = data.find((m) => m.id === editId);
    if (!target) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setEditing(target);
      setForm({
        name: target.name, email: target.email, phone: target.phone,
        memberType: target.memberType, studentId: target.studentId ?? "",
        grade: target.grade ?? "", departmentId: target.departmentId ?? "",
        courseId: target.courseId ?? "", yearLevel: target.yearLevel ?? "",
        section: target.section ?? "", canSignIn: Boolean(target.userId), password: "",
      });
      setFormError(null);
      setOpen(true);
      window.history.replaceState({}, "", window.location.pathname);
    });
    return () => { cancelled = true; };
  }, [data, canManageMembers]);

  const members = useMemo(
    () =>
      filterMembers(data ?? [], {
        query,
        type: typeFilter,
        departmentId: departmentFilter,
        courseId: courseFilter,
        yearLevel: yearFilter,
      }),
    [data, query, typeFilter, departmentFilter, courseFilter, yearFilter]
  );
  const filterCourses = coursesForDepartment(master.courses, departmentFilter);
  const deptCode = useMemo(() => new Map(master.departments.map((d) => [d.id, d.code])), [master]);
  const courseCode = useMemo(() => new Map(master.courses.map((c) => [c.id, c.code])), [master]);
  const filtersActive = Boolean(query || typeFilter !== "all" || departmentFilter || courseFilter || yearFilter);

  function clearFilters() {
    setQuery("");
    setTypeFilter("all");
    setDepartmentFilter("");
    setCourseFilter("");
    setYearFilter("");
  }

  /** Downloads exactly the rows on screen (the filtered list). */
  function downloadCsv() {
    const csv = membersToCsv(members, master);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `borrowers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  // Restricted view rendered after all hooks (rules of hooks): the previous
  // early return before useMemo crashed React when session data arrived late.
  const restrictedView = Boolean(me) && !canViewMembers;

  function openCreate() {
    if (!canManageMembers) return;
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setOpen(true);
  }

  function openEdit(member: Member) {
    if (!canManageMembers) return;
    setEditing(member);
    setForm({
      name: member.name,
      email: member.email,
      phone: member.phone,
      memberType: member.memberType,
      studentId: member.studentId ?? "",
      grade: member.grade ?? "",
      departmentId: member.departmentId ?? "",
      courseId: member.courseId ?? "",
      yearLevel: member.yearLevel ?? "",
      section: member.section ?? "",
      canSignIn: Boolean(member.userId),
      password: "",
    });
    setFormError(null);
    setOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canManageMembers) return;
    setBusy(true);
    setFormError(null);
    const payload = {
      name: form.name,
      email: form.email,
      phone: form.phone,
      memberType: form.memberType,
      // ID number for every patron type (student, faculty, teacher).
      studentId: form.memberType === "staff" ? null : form.studentId,
      grade: form.memberType === "student" ? form.grade : null,
      // Students require a department; faculty/teachers may record one.
      departmentId:
        form.memberType === "student" || form.memberType === "faculty" || form.memberType === "teacher"
          ? form.departmentId || null
          : null,
      courseId: form.memberType === "student" ? form.courseId : null,
      yearLevel: form.memberType === "student" ? form.yearLevel : null,
      section: form.memberType === "student" ? form.section : null,
    };
    try {
      if (editing) {
        await apiJson(`/api/members/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        // Keep the sign-in account in step: same name; admins may set a
        // new password.
        if (editing.userId) {
          const account: Record<string, string> = {};
          if (form.name.trim() !== editing.name) account.name = form.name.trim();
          if (isAdmin && form.password) account.password = form.password;
          if (Object.keys(account).length > 0) {
            await apiJson(`/api/users/${editing.userId}`, { method: "PATCH", body: JSON.stringify(account) });
          }
        }
      } else if (form.canSignIn && canHaveSignIn(form.memberType)) {
        // One step: the sign-in account and its borrower record together.
        const body: Record<string, unknown> = {
          name: form.name, email: form.email, password: form.password, role: form.memberType,
          studentId: form.studentId,
        };
        if (form.phone.trim()) body.phone = form.phone;
        if (form.memberType === "student") {
          Object.assign(body, {
            departmentId: form.departmentId, courseId: form.courseId,
            yearLevel: form.yearLevel, section: form.section,
          });
        } else if (form.departmentId) {
          body.departmentId = form.departmentId;
        }
        await apiJson("/api/users", { method: "POST", body: JSON.stringify(body) });
      } else {
        await apiJson("/api/members", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setOpen(false);
      await Promise.all([reload(), usersApi.reload()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Not saved. Try again.");
      void reload();
    } finally {
      setBusy(false);
    }
  }

  async function approveRequest(person: PublicUser) {
    setActionError(null);
    try {
      await apiJson(`/api/users/${person.id}`, { method: "PATCH", body: JSON.stringify({ status: "active" }) });
      // Approving a student also turns on their borrower record in the
      // database; approving faculty only turns on the sign-in. Turn the
      // record on here too, or they could sign in but not borrow.
      const record = (data ?? []).find((m) => m.userId === person.id);
      if (record && !record.active) {
        await apiJson(`/api/members/${record.id}`, { method: "PATCH", body: JSON.stringify({ active: true }) });
      }
      await Promise.all([reload(), usersApi.reload()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The account wasn’t approved. Try again.");
      void Promise.all([reload(), usersApi.reload()]);
    }
  }

  async function rejectRequest(person: PublicUser) {
    const ok = await dialogs.confirm({
      title: `Reject ${person.name}’s request?`,
      message: "Their account request is deleted. They can ask again later.",
      confirmLabel: "Reject request",
      danger: true,
    });
    if (!ok) return;
    setActionError(null);
    try {
      // A request is two things: the waiting sign-in account and its
      // turned-off borrower record. Remove the record first (so nothing is
      // left behind and the account isn't blocked by it), then the account.
      const record = (data ?? []).find((m) => m.userId === person.id);
      if (record) await apiJson(`/api/members/${record.id}`, { method: "DELETE" });
      await apiJson(`/api/users/${person.id}`, { method: "DELETE" });
      await Promise.all([reload(), usersApi.reload()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The request wasn’t rejected. Try again.");
      void reload();
    }
  }

  async function toggleActive(member: Member) {
    if (!canManageMembers) return;
    setActionError(null);
    try {
      await apiJson(`/api/members/${member.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !member.active }),
      });
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The borrower wasn’t updated. Try again.");
    }
  }

  async function onDelete(member: Member) {
    if (!canDeleteMembers) return;
    const ok = await dialogs.confirm({
      title: "Remove this borrower?",
      message: member.userId
        ? "Their borrower record and their sign-in account are deleted. This can’t be undone."
        : "Their borrower record is deleted. This can’t be undone.",
      confirmLabel: "Remove borrower",
      danger: true,
    });
    if (!ok) return;
    setActionError(null);
    try {
      // The borrower record first: it refuses if they ever borrowed a book,
      // and then the sign-in account is left untouched.
      await apiJson(`/api/members/${member.id}`, { method: "DELETE" });
      if (member.userId) {
        await apiJson(`/api/users/${member.userId}`, { method: "DELETE" });
      }
      await Promise.all([reload(), usersApi.reload()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The borrower wasn’t removed. Try again.");
      void reload();
    }
  }

  return (
    <div>
      <PageHeader
        title="Borrowers"
        subtitle={
          restrictedView
            ? "Only librarians and admins can open the borrower list."
            : canManageMembers
              ? "Add and look after everyone who borrows books, and their sign-in accounts."
              : "See the borrower list. Only librarians and admins can add or change borrowers."
        }
        action={
          canManageMembers ? (
            <Button variant="primary" onClick={openCreate}>
              Add borrower
            </Button>
          ) : undefined
        }
      />

      {restrictedView ? (
        <Card>
          <EmptyState
            title="Only for library staff"
            body={`Signed in as ${roleLabel(me!.user.role)}. You can update only your own profile.`}
          />
        </Card>
      ) : (
      <>
      {canManageMembers && requests.length > 0 && (
        <Card title={`Account requests (${requests.length})`} className="mb-4">
          <p className="text-muted mb-3 text-sm">
            These people asked for an account and can&apos;t sign in yet. Check their school ID at the desk, then approve.
          </p>
          <ul className="space-y-2">
            {requests.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                <div>
                  <p className="font-semibold">{person.name}</p>
                  <p className="text-xs text-muted">{person.email} · {roleLabel(person.role)}</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="primary" onClick={() => approveRequest(person)} aria-label={`Approve ${person.name}`}>
                    Approve
                  </Button>
                  {isAdmin && (
                    <Button variant="danger" onClick={() => rejectRequest(person)} aria-label={`Reject ${person.name}`}>
                      Reject
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="panel p-4 md:p-5">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <input
            type="search"
            className="field max-w-md"
            aria-label="Search borrowers"
            placeholder="Search name, email, phone or ID number"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Borrower type">
            {typeFilters.map((key) => (
              <Button
                key={key}
                variant={typeFilter === key ? "primary" : "ghost"}
                aria-pressed={typeFilter === key}
                onClick={() => setTypeFilter(key)}
              >
                {key === "all" ? "All" : typeLabel(key)}
              </Button>
            ))}
          </div>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto] lg:items-end">
          <div>
            <label className="label" htmlFor="filter-department">Department</label>
            <select id="filter-department" className="field" value={departmentFilter}
              onChange={(e) => {
                const next = e.target.value;
                setDepartmentFilter(next);
                // Drop a course that doesn't belong to the new department.
                if (courseFilter && !coursesForDepartment(master.courses, next).some((c) => c.id === courseFilter)) {
                  setCourseFilter("");
                }
              }}>
              <option value="">All departments</option>
              {master.departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="filter-course">Course</label>
            <select id="filter-course" className="field" value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}>
              <option value="">All courses</option>
              {filterCourses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="filter-year">Year level</label>
            <select id="filter-year" className="field" value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}>
              <option value="">All year levels</option>
              {YEAR_LEVELS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <Button variant="ghost" onClick={clearFilters} disabled={!filtersActive}>
            Clear filters
          </Button>
          <Button variant="ghost" onClick={downloadCsv} disabled={members.length === 0}>
            Download CSV ({members.length})
          </Button>
        </div>

        {actionError && <ErrorState message={actionError} />}

        <Table
          caption="Borrowers"
          columns={["Name", "Type", "ID number", "Contact", "Joined", "Status", { label: "Actions", hideLabel: true }]}
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={members.length === 0}
          empty={{
            title: filtersActive ? "No borrowers match these filters" : "No borrowers yet",
            body: filtersActive ? "Clear the filters or try a different search." : "Add a borrower to start checking out books.",
          }}
        >
                {members.map((member) => (
                  <tr key={member.id}>
                    <td className="font-semibold">{member.name}</td>
                    <td>
                      <Badge tone={member.memberType === "student" ? "info" : "ok"}>{typeLabel(member.memberType)}</Badge>
                    </td>
                    <td>
                      {member.memberType === "student" ? (
                        <>
                          <p>{member.studentId || "—"}</p>
                          <p className="text-xs text-muted">
                            {[
                              member.departmentId ? deptCode.get(member.departmentId) : null,
                              member.courseId ? courseCode.get(member.courseId) : null,
                              member.yearLevel,
                              member.section,
                            ].filter(Boolean).join(" · ") || member.grade || "No school details"}
                          </p>
                        </>
                      ) : member.studentId ? (
                        <>
                          <p>{member.studentId}</p>
                          {member.departmentId && deptCode.get(member.departmentId) && (
                            <p className="text-xs text-muted">
                              {deptCode.get(member.departmentId)}
                            </p>
                          )}
                        </>
                      ) : (
                        <span className="text-muted">
                          —
                        </span>
                      )}
                    </td>
                    <td>
                      <p>{member.email}</p>
                      <p className="text-xs text-muted">
                        {member.phone}
                      </p>
                    </td>
                    <td>{formatDate(member.joinedAt)}</td>
                    <td>
                      {member.userId && waitingAccountIds.has(member.userId) ? (
                        <>
                          <Badge tone="warn">Waiting for approval</Badge>
                          <p className="mt-1 text-xs text-muted">Approve at the top of this page</p>
                        </>
                      ) : (
                        <>
                          <Badge tone={member.active ? "ok" : "warn"}>{member.active ? "Active" : "Turned off"}</Badge>
                          <p className="mt-1 text-xs text-muted">{member.userId ? "Can sign in" : "No sign-in"}</p>
                        </>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-2">
                        {canManageMembers && (
                          <>
                            <Button variant="ghost" onClick={() => openEdit(member)}>
                              Edit
                            </Button>
                            {/* A waiting request is turned on by Approve, not here. */}
                            {!(member.userId && waitingAccountIds.has(member.userId)) && (
                              <Button variant="ghost" onClick={() => toggleActive(member)}>
                                {member.active ? "Turn off" : "Turn on"}
                              </Button>
                            )}
                            {canDeleteMembers && (
                              <Button variant="danger" onClick={() => onDelete(member)}>
                                Delete
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
        </Table>
      </div>

      <Modal
        open={open && canManageMembers}
        title={editing ? "Edit borrower" : "Add borrower"}
        onClose={() => setOpen(false)}
      >
        <form className="space-y-3" onSubmit={onSubmit}>
          {formError && <ErrorState message={formError} />}
          <div>
            <label className="label" htmlFor="memberType">
              Borrower type
            </label>
            <select
              id="memberType"
              className="field"
              value={form.memberType}
              // Linked to a login account: the category follows the account
              // role, which is set when the account is created.
              disabled={Boolean(editing?.userId)}
              title={editing?.userId ? "This borrower has a sign-in account. Its type was set when the account was made." : undefined}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  memberType: e.target.value as MemberType,
                }))
              }
            >
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="staff">Staff</option>
                          </select>
          </div>
          {(
            [
              ["name", "Full name"],
              ["email", "Email"],
              ["phone", "Phone"],
            ] as const
          ).map(([key, label]) => {
            // A phone is needed for desk-only borrowers (the desk calls them);
            // optional when they can sign in and get notices online.
            const phoneOptional = key === "phone" && !editing && form.canSignIn && canHaveSignIn(form.memberType);
            return (
            <div key={key}>
              <label className="label" htmlFor={key}>
                {phoneOptional ? "Phone (optional)" : label}
              </label>
              <input
                id={key}
                className="field"
                required={!phoneOptional}
                type={key === "email" ? "email" : "text"}
                readOnly={key === "email" && Boolean(editing?.userId)}
                title={key === "email" && editing?.userId ? "This is the email they sign in with. You can’t change it here." : undefined}
                value={form[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              />
            </div>
            );
          })}
          {!editing && canHaveSignIn(form.memberType) && (
            <div className="space-y-2 rounded-lg border border-[var(--line)] p-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={form.canSignIn}
                  onChange={(e) => setForm((f) => ({ ...f, canSignIn: e.target.checked }))}
                />
                Can sign in to the website
              </label>
              <p className="text-xs text-muted">
                {form.canSignIn
                  ? "They can find books, ask to borrow, and see their due dates and fines online."
                  : "Desk only: the librarian checks out books for them. They can’t sign in."}
              </p>
              {form.canSignIn && (
                <div>
                  <label className="label" htmlFor="password">Password</label>
                  <input
                    id="password"
                    className="field"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  />
                  <p className="mt-1 text-xs text-muted">At least {MIN_PASSWORD_LENGTH} characters. Give it to them at the desk.</p>
                </div>
              )}
            </div>
          )}
          {!editing && form.memberType === "staff" && (
            <p className="text-xs text-muted">School staff borrowers can&apos;t sign in. The librarian checks out books for them.</p>
          )}
          {editing?.userId && isAdmin && (
            <div>
              <label className="label" htmlFor="password">New password (optional)</label>
              <input
                id="password"
                className="field"
                type="password"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                placeholder="Leave blank to keep the current one"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
          )}
          {form.memberType === "student" && (
            <>
              <StudentIdField value={form.studentId}
                onChange={(studentId) => setForm((f) => ({ ...f, studentId }))} />
              <AcademicFields mode="student" master={master} value={form}
                onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
              {(editing || !form.canSignIn) && (
              <div>
                <label className="label" htmlFor="grade">
                  Old grade / class
                </label>
                <input
                  id="grade"
                  className="field"
                  value={form.grade}
                  onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}
                  placeholder="From old records only. This is not the year level."
                />
              </div>
              )}
            </>
          )}
          {(form.memberType === "faculty" || form.memberType === "teacher") && (
            <AcademicFields mode="department" master={master} value={form}
              onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
          )}
          {form.memberType !== "student" && (
            <StudentIdField memberType={form.memberType} value={form.studentId}
              onChange={(studentId) => setForm((f) => ({ ...f, studentId }))} />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" busy={busy} busyLabel="Saving…">
              Save borrower
            </Button>
          </div>
        </form>
      </Modal>
      {dialogs.element}
      </>
      )}
    </div>
  );
}
