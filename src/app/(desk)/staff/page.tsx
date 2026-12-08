"use client";

import { useMemo, useState, type FormEvent } from "react";
import { isPatron, roleLabel } from "@/lib/permissions";
import type { PublicUser, UserRole } from "@/lib/types";
import { apiJson, useApi } from "@/lib/hooks";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { MIN_PASSWORD_LENGTH } from "@/lib/staff-rules";
import { Badge, Button, ButtonLink, Card, EmptyState, ErrorState, Modal, PageHeader, Table, useDialogs } from "@/components/ui";
import { AcademicSetup } from "@/components/AcademicSetup";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

const emptyForm = {
  name: "",
  email: "",
  password: "",
  role: "librarian" as UserRole,
};

// Borrowers (students, faculty) and their sign-in accounts are added on the
// Borrowers page. This page is for library staff accounts only.
const staffRoles: UserRole[] = ["librarian", "admin"];

const roleBlurbs: Partial<Record<UserRole, string>> = {
  admin: "Full control, including staff accounts, borrowing rules and settings.",
  librarian: "Runs the library desk: books, borrowers, check out and check in, fines and reports.",
};

export default function StaffPage() {
  const { session: me } = useDeskSession();
  const isAdmin = me?.user?.role === "admin";

  const { data, loading, error, reload } = useApi<PublicUser[]>(isAdmin ? "/api/users" : null);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PublicUser | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const dialogs = useDialogs();

  const staff = useMemo(() => (data ?? []).filter((person) => !isPatron(person)), [data]);
  const adminCount = staff.filter((person) => person.role === "admin").length;

  if (me && !isAdmin) {
    return (
      <div>
        <PageHeader title="Staff accounts" />
        <Card>
          <EmptyState
            title="Admins only"
            body="Borrowers and their sign-in accounts are on the Borrowers page."
            action={<ButtonLink href="/members">Go to Borrowers</ButtonLink>}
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
    setForm({ name: person.name, email: person.email, password: "", role: person.role });
    setFormError(null);
    setOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      if (editing) {
        // The role is chosen when the account is made and isn't changed here.
        const profile: Record<string, unknown> = {};
        if (form.name.trim() !== editing.name) profile.name = form.name;
        if (form.password) profile.password = form.password;
        if (Object.keys(profile).length > 0) {
          await apiJson(`/api/users/${editing.id}`, { method: "PATCH", body: JSON.stringify(profile) });
        }
      } else {
        await apiJson("/api/users", {
          method: "POST",
          body: JSON.stringify({ name: form.name, email: form.email, password: form.password, role: form.role }),
        });
      }
      setOpen(false);
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Not saved. Try again.");
      void reload();
    } finally {
      setBusy(false);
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
        title="Staff accounts"
        subtitle="Librarian and admin accounts. Borrowers and their sign-in accounts are on the Borrowers page."
        action={
          <Button variant="primary" onClick={openCreate}>
            Add staff account
          </Button>
        }
      />

      <div className="panel p-4 md:p-5">
        {actionError && <ErrorState message={actionError} />}
        <Table
          caption="Staff accounts"
          columns={["Name", "Email", "Role", { label: "Actions", hideLabel: true }]}
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={staff.length === 0}
          empty={{ title: "No staff accounts yet", body: "Add a librarian or admin to get started." }}
        >
          {staff.map((person) => {
            const isSelf = person.id === me?.user?.id;
            const lastAdmin = person.role === "admin" && adminCount <= 1;
            return (
              <tr key={person.id}>
                <td className="font-semibold">
                  {person.name}
                  {isSelf && <span className="ml-2 text-xs font-normal text-muted">you</span>}
                </td>
                <td>{person.email}</td>
                <td>
                  <Badge tone={person.role === "admin" ? "info" : "ok"}>{roleLabel(person.role)}</Badge>
                  <p className="mt-1 text-xs text-muted">{roleBlurbs[person.role]}</p>
                </td>
                <td>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" onClick={() => openEdit(person)}>
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => onDelete(person)}
                      disabled={isSelf || lastAdmin}
                      title={isSelf ? "You cannot delete your own account" : lastAdmin ? "The library needs at least one admin" : undefined}
                    >
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      </div>

      <AcademicSetup />

      <Modal open={open} title={editing ? `Edit ${editing.name}` : "Add staff account"} onClose={() => setOpen(false)}>
        <form className="space-y-3" onSubmit={onSubmit}>
          {formError && <ErrorState message={formError} />}
          <div>
            <label className="label" htmlFor="name">Name</label>
            <input id="name" className="field" required value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="field" type="email" required disabled={Boolean(editing)} value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            {editing && <p className="mt-1 text-xs text-muted">Email is how this person signs in and cannot be changed here.</p>}
          </div>
          <div>
            <label className="label" htmlFor="role">Role</label>
            {editing ? (
              <>
                <p id="role" className="field bg-transparent">{roleLabel(editing.role)}</p>
                <p className="mt-1 text-xs text-muted">The role is set when the account is made and can&apos;t be changed here.</p>
              </>
            ) : (
              <select id="role" className="field" value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as UserRole }))}>
                {staffRoles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
              </select>
            )}
            <p className="mt-1 text-xs text-muted">{roleBlurbs[form.role]}</p>
          </div>
          <div>
            <label className="label" htmlFor="password">{editing ? "New password (optional)" : "Password"}</label>
            <input id="password" className="field" type="password" autoComplete="new-password" required={!editing}
              minLength={MIN_PASSWORD_LENGTH} value={form.password}
              placeholder={editing ? "Leave blank to keep the current one" : ""}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
            <p className="mt-1 text-xs text-muted">At least {MIN_PASSWORD_LENGTH} characters.</p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" busy={busy} busyLabel="Saving…">
              {editing ? "Save changes" : "Add staff account"}
            </Button>
          </div>
        </form>
      </Modal>
      {dialogs.element}
    </div>
  );
}
