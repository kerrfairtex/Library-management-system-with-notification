"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { canAccess, isPatron, roleLabel } from "@/lib/permissions";
import type { PublicUser, UserRole } from "@/lib/types";
import { apiJson, useApi } from "@/lib/hooks";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { MIN_PASSWORD_LENGTH } from "@/lib/staff-rules";
import { Badge, Button, Card, EmptyState, ErrorState, Modal, PageHeader, Table, useDialogs } from "@/components/ui";
import { AcademicSetup } from "@/components/AcademicSetup";
import { AcademicFields, StudentIdField, type AcademicMaster } from "@/components/AcademicFields";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

const emptyForm = {
  name: "",
  email: "",
  password: "",
  role: "student" as UserRole,
  phone: "",
  studentId: "",
  departmentId: "",
  courseId: "",
  yearLevel: "",
  section: "",
};

const academicRoles: UserRole[] = ["student", "faculty", "teacher"];
// New accounts: no teacher (faculty covers teaching staff). Existing teacher
// accounts keep working.
const createRoles: UserRole[] = ["student", "faculty"];
const allCreateRoles: UserRole[] = [...createRoles, "librarian", "admin"];

const roleBlurbs: Record<UserRole, string> = {
  admin: "Full control, including staff accounts, roles and settings.",
  librarian: "Runs the library desk and adds borrowers. Cannot manage staff accounts.",
  student: "Borrows books. Needs a Student ID, department, course, year and section.",
  faculty: "Borrows books. Needs an Employee/Faculty ID.",
  teacher: "Borrows books. Needs an Employee/Faculty ID.",
};

function roleBlurb(role: UserRole): string {
  return roleBlurbs[role];
}

export default function StaffPage() {
  const { session: me } = useDeskSession();
  const isAdmin = me?.user?.role === "admin";
  // Librarians manage patron accounts only; the API enforces the same scope.
  const canManageAccounts = canAccess(me?.user, "members.write");
  const roleOptions = isAdmin ? allCreateRoles : createRoles;
  const canEditPerson = (person: PublicUser) => isAdmin || isPatron(person);

  const { data, loading, error, reload } = useApi<PublicUser[]>(
    canManageAccounts ? "/api/users" : null
  );

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PublicUser | null>(null);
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
      .then((data) => {
        if (data && !cancelled) setMaster(data);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const staff = useMemo(() => data ?? [], [data]);
  const adminCount = staff.filter((person) => person.role === "admin").length;

  const pending = useMemo(() => staff.filter((p) => p.status === "pending"), [staff]);

  if (me && !canManageAccounts) {
    return (
      <div>
        <PageHeader
          title="Accounts"
          subtitle="Librarians and admins create and manage sign-in accounts."
        />
        <Card>
          <EmptyState
            title="Librarians and admins only"
            body="Ask an admin to change your role if you need to manage accounts."
          />
        </Card>
      </div>
    );
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setOpen(true);
  }

  function openEdit(person: PublicUser) {
    setEditing(person);
    setForm({
      name: person.name, email: person.email, password: "", role: person.role, phone: "",
      studentId: "", departmentId: "", courseId: "", yearLevel: "", section: "",
    });
    setFormError(null);
    setOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      if (editing) {
        // A role is chosen when the account is created and isn't changed
        // here. Send the profile only when it actually changed.
        const profile: Record<string, unknown> = {};
        if (form.name.trim() !== editing.name) profile.name = form.name;
        if (form.password) profile.password = form.password;
        if (Object.keys(profile).length > 0) {
          await apiJson(`/api/users/${editing.id}`, {
            method: "PATCH",
            body: JSON.stringify(profile),
          });
        }
      } else {
        // Send only the academic fields the chosen role uses.
        const body: Record<string, unknown> = {
          name: form.name, email: form.email, password: form.password, role: form.role,
        };
        if (academicRoles.includes(form.role) && form.phone.trim()) body.phone = form.phone;
        if (form.role === "student") {
          Object.assign(body, {
            studentId: form.studentId, departmentId: form.departmentId, courseId: form.courseId,
            yearLevel: form.yearLevel, section: form.section,
          });
        } else if (academicRoles.includes(form.role)) {
          // Faculty/teacher need an Employee/Faculty ID.
          if (form.studentId.trim()) body.studentId = form.studentId;
          if ((form.role === "faculty" || form.role === "teacher") && form.departmentId) {
            body.departmentId = form.departmentId;
          }
        }
        await apiJson("/api/users", {
          method: "POST",
          body: JSON.stringify(body),
        });
      }
      setOpen(false);
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Not saved. Try again.");
      // An edit is up to two requests (profile, then role); if the second
      // fails the first may already be saved, so refresh the list.
      void reload();
    } finally {
      setBusy(false);
    }
  }

  async function approvePending(person: PublicUser) {
    setActionError(null);
    try {
      await apiJson(`/api/users/${person.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "active" }),
      });
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The account wasn’t approved. Try again.");
    }
  }

  async function onDelete(person: PublicUser) {
    const ok = await dialogs.confirm({
      title: `Remove ${person.name}’s access?`,
      message: "Their sign-in account is deleted. This can’t be undone.",
      confirmLabel: "Delete account",
      danger: true,
    });
    if (!ok) return;
    setActionError(null);
    try {
      await apiJson(`/api/users/${person.id}`, { method: "DELETE" });
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The account wasn’t removed. Try again.");
    }
  }

  return (
    <div>
      <PageHeader
      title={isAdmin ? "User accounts" : "Borrower accounts"}
      subtitle={
        isAdmin
          ? "Make accounts, choose each person’s role, and control who can sign in."
          : "Create and edit borrower accounts for students and faculty."
      }
        action={
          <Button variant="primary" onClick={openCreate}>
          Add user
          </Button>
        }
      />

      <div className="panel p-4 md:p-5">
        {actionError && <ErrorState message={actionError} />}

        {!loading && pending.length > 0 && (
          <section className="mb-6 space-y-3">
            <div>
              <h2 className="display text-xl">Account requests</h2>
              <p className="mt-1 text-sm text-muted">
                These people asked for an account and can&apos;t sign in yet.
                Check their school ID at the desk, then approve.
              </p>
            </div>
            {pending.map((person) => (
              <div
                key={person.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3"
              >
                <div>
                  <p className="font-semibold">{person.name}</p>
                  <p className="text-xs text-muted">
                    {person.email} · {roleLabel(person.role)}
                  </p>
                </div>
                {canEditPerson(person) && (
                  <div className="flex gap-2">
                    <Button variant="primary"
                      onClick={() => approvePending(person)}
                    >
                      Approve
                    </Button>
                    {isAdmin && (
                      <Button variant="danger"
                        onClick={() => onDelete(person)}
                      >
                        Reject
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </section>
        )}

        <Table
          caption={isAdmin ? "User accounts" : "Borrower accounts"}
          columns={["Name", "Email", "Role", { label: "Actions", hideLabel: true }]}
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={staff.length === 0}
          empty={{ title: "No accounts yet", body: "Add a student or faculty member to get started." }}
        >
                {staff.map((person) => {
                  const isSelf = person.id === me?.user?.id;
                  const lastAdmin = person.role === "admin" && adminCount <= 1;
                  return (
                    <tr key={person.id}>
                      <td className="font-semibold">
                        {person.name}
                        {person.status === "pending" && (
                          <Badge tone="warn" className="ml-2">Pending</Badge>
                        )}
                        {isSelf && (
                          <span className="ml-2 text-xs font-normal text-muted">
                            you
                          </span>
                        )}
                      </td>
                      <td>{person.email}</td>
                      <td>
                        <Badge tone={person.role === "admin" ? "info" : "ok"}>{roleLabel(person.role)}</Badge>
                        <p className="mt-1 text-xs text-muted">
                          {roleBlurb(person.role)}
                        </p>
                      </td>
                      <td>
                        {canEditPerson(person) && (
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button variant="ghost"
                            onClick={() => openEdit(person)}
                          >
                            Edit
                          </Button>
                          {isAdmin && (
                          <Button variant="danger"
                            onClick={() => onDelete(person)}
                            disabled={isSelf || lastAdmin}
                            title={
                              isSelf
                                ? "You cannot delete your own account"
                                : lastAdmin
                                  ? "The library needs at least one admin"
                                  : undefined
                            }
                          >
                            Delete
                          </Button>
                          )}
                        </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
        </Table>
      </div>

      {isAdmin && <AcademicSetup />}

      <Modal
        open={open}
        title={editing ? `Edit ${editing.name}` : "Add user"}
        onClose={() => setOpen(false)}
      >
        <form className="space-y-3" onSubmit={onSubmit}>
          {formError && <ErrorState message={formError} />}

          <div>
            <label className="label" htmlFor="name">
              Name
            </label>
            <input
              id="name"
              className="field"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>

          <div>
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              className="field"
              type="email"
              required
              disabled={Boolean(editing)}
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
            {editing && (
              <p className="mt-1 text-xs text-muted">
                Email is how this person signs in and cannot be changed here.
              </p>
            )}
          </div>

          <div>
            <label className="label" htmlFor="role">
              Role
            </label>
            {editing ? (
              <>
                <p id="role" className="field bg-transparent">{roleLabel(editing.role)}</p>
                <p className="mt-1 text-xs text-muted">
                  The role is set when the account is created and can&apos;t be changed here.
                </p>
              </>
            ) : (
              <select
                id="role"
                className="field"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as UserRole }))}
              >
                {roleOptions.map((r) => (
                  <option key={r} value={r}>{roleLabel(r)}</option>
                ))}
              </select>
            )}
            <p className="mt-1 text-xs text-muted">
              {roleBlurb(form.role)}
            </p>
          </div>

          {!editing && academicRoles.includes(form.role) && (
            <div>
              <label className="label" htmlFor="phone">Phone (optional)</label>
              <input
                id="phone"
                className="field"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                placeholder="0917 123 4567"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
          )}

          {(isAdmin || !editing) && (
          <div>
            <label className="label" htmlFor="password">
              {editing ? "New password (optional)" : "Password"}
            </label>
            <input
              id="password"
              className="field"
              type="password"
              required={!editing}
              minLength={MIN_PASSWORD_LENGTH}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder={editing ? "Leave blank to keep the current one" : ""}
            />
            <p className="mt-1 text-xs text-muted">
              At least {MIN_PASSWORD_LENGTH} characters.
            </p>
          </div>
          )}


          {editing && isPatron(form.role) && (
            <p className="text-xs text-muted">
              Change ID numbers and school details on the Borrowers page.
            </p>
          )}
          {form.role === "student" && !editing && (
            <div className="space-y-3 rounded-lg border border-[var(--line)] p-3">
              <p className="text-xs font-semibold">Student information (required)</p>
              <StudentIdField value={form.studentId}
                onChange={(studentId) => setForm((f) => ({ ...f, studentId }))} />
              <AcademicFields mode="student" master={master} value={form}
                onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
            </div>
          )}
          {(form.role === "faculty" || form.role === "teacher") && !editing && (
            <div className="space-y-3 rounded-lg border border-[var(--line)] p-3">
              <p className="text-xs font-semibold">{roleLabel(form.role)} information</p>
              <StudentIdField memberType={form.role} value={form.studentId}
                onChange={(studentId) => setForm((f) => ({ ...f, studentId }))} />
              <AcademicFields mode="department" master={master} value={form}
                onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Saving…" : editing ? "Save changes" : "Create account"}
            </Button>
          </div>
        </form>
      </Modal>
      {dialogs.element}
    </div>
  );
}
