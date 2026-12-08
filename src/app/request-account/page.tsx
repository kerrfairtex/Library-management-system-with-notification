"use client";

/*
 * Request an account. There is no self sign-up: this saves a pending account
 * that can't sign in until a librarian checks the person's school ID at the
 * desk and approves it (src/lib/account-request.ts).
 */
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { apiJson, useApi } from "@/lib/hooks";
import { idNumberLabel } from "@/lib/academic";
import { MIN_PASSWORD_LENGTH } from "@/lib/staff-rules";
import { REQUESTABLE_ROLES, type RequestableRole } from "@/lib/account-request";
import { AcademicFields, type AcademicMaster } from "@/components/AcademicFields";
import { LoginShell } from "@/components/LoginShell";

const TYPE_LABEL: Record<RequestableRole, string> = {
  student: "Student",
  faculty: "Faculty",
};

const EMPTY = {
  role: "student" as RequestableRole,
  name: "",
  email: "",
  phone: "",
  studentId: "",
  departmentId: "",
  courseId: "",
  yearLevel: "",
  section: "",
  password: "",
  confirmPassword: "",
  website: "",
};

function RequestForm() {
  const errorId = useId();
  const master = useApi<AcademicMaster>("/api/account-requests");
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));
  const lists: AcademicMaster = master.data ?? { departments: [], courses: [] };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirmPassword) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      await apiJson("/api/account-requests", { method: "POST", body: JSON.stringify(form) });
      setSent(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your request wasn't sent. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-4" role="status">
        <header className="login-form-header">
          <h2 className="login-form-title">Request sent</h2>
          <p className="login-form-subtitle">Your account isn&apos;t active yet. To turn it on:</p>
        </header>
        <ol className="request-steps">
          <li>Bring your school ID to the library desk.</li>
          <li>A librarian checks it and approves your account.</li>
          <li>Then sign in with {form.email || "your email"} and the password you chose.</li>
        </ol>
        <Link href="/login" className="btn btn-primary login-submit">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form className="login-form" onSubmit={onSubmit} noValidate>
      <header className="login-form-header">
        <h2 className="login-form-title">Request an account</h2>
        <p className="login-form-subtitle">
          For TRAC students and faculty. A librarian checks your school ID before your account works.
        </p>
        <p className="request-required-note">* required</p>
      </header>

      {error && (
        <div id={errorId} className="login-alert" role="alert" aria-live="assertive">
          {error}
        </div>
      )}

      <div className="request-grid">
        <section className="request-section" aria-labelledby="about-you">
          <h3 id="about-you" className="request-section-title">About you</h3>
          <fieldset>
            <legend className="label">I am a *</legend>
            <div className="request-types">
              {REQUESTABLE_ROLES.map((role) => (
                <label key={role} className="request-type">
                  <input
                    type="radio"
                    name="role"
                    value={role}
                    checked={form.role === role}
                    onChange={() => set({ role, courseId: "", yearLevel: "", section: "" })}
                  />
                  {TYPE_LABEL[role]}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label className="label" htmlFor="name">Full name *</label>
            <input id="name" className="field" autoComplete="name" required maxLength={120}
              value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </div>

          <div className="request-grid request-grid-2">
            <div>
              <label className="label" htmlFor="email">Email *</label>
              <input id="email" className="field" type="email" inputMode="email" autoComplete="email" required
                value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="name@example.com" />
            </div>
            <div>
              <label className="label" htmlFor="phone">Phone (optional)</label>
              <input id="phone" className="field" type="tel" inputMode="tel" autoComplete="tel"
                value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
            </div>
          </div>
        </section>

        <section className="request-section" aria-labelledby="school-details">
          <h3 id="school-details" className="request-section-title">School details</h3>
          <div>
            <label className="label" htmlFor="studentId">{idNumberLabel(form.role)} *</label>
            <input id="studentId" className="field" required autoComplete="off" spellCheck={false} maxLength={30}
              value={form.studentId} onChange={(e) => set({ studentId: e.target.value })} placeholder="2026-00125" />
            <p className="field-hint">Exactly as printed on your school ID. The librarian compares the two.</p>
          </div>

          {master.error ? (
            <p className="field-hint">
              {form.role === "student"
                ? "The department list didn’t load. Students need it to send a request: reload the page in a moment, or ask at the library desk."
                : "The department list didn’t load. You can still send the request; the department is optional for faculty."}
            </p>
          ) : (
            <AcademicFields
              mode={form.role === "student" ? "student" : "department"}
              master={lists}
              value={form}
              onChange={(patch) => set(patch)}
            />
          )}
        </section>

        <section className="request-section" aria-labelledby="password-title">
          <h3 id="password-title" className="request-section-title">Password</h3>
          <div className="request-grid request-grid-2">
            <div>
              <label className="label" htmlFor="password">Password *</label>
              <input id="password" className="field" type="password" autoComplete="new-password" required
                minLength={MIN_PASSWORD_LENGTH} value={form.password} onChange={(e) => set({ password: e.target.value })} />
              <p className="field-hint">At least {MIN_PASSWORD_LENGTH} characters.</p>
            </div>
            <div>
              <label className="label" htmlFor="confirmPassword">Type it again *</label>
              <input id="confirmPassword" className="field" type="password" autoComplete="new-password" required
                value={form.confirmPassword} onChange={(e) => set({ confirmPassword: e.target.value })} />
            </div>
          </div>
        </section>

        {/* Hidden from people; bots that fill every field are ignored. */}
        <div className="request-hp" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input id="website" tabIndex={-1} autoComplete="off" value={form.website}
            onChange={(e) => set({ website: e.target.value })} />
        </div>
      </div>

      <button
        type="submit"
        className="btn btn-primary login-submit mt-4"
        disabled={busy || !form.name.trim() || !form.email.trim() || !form.studentId.trim() || !form.password}
        aria-busy={busy}
      >
        {busy ? "Sending…" : "Send request"}
      </button>

      <p className="login-request">
        Already have an account?{" "}
        <Link href="/login" className="login-link">Sign in</Link>
      </p>
    </form>
  );
}

export default function RequestAccountPage() {
  return (
    <LoginShell
      wide
      headline="Get a library account"
      support="Send a request, then show your school ID at the library desk. Only people on campus get access."
    >
      <RequestForm />
    </LoginShell>
  );
}
