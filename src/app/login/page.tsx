"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useId, useState, type FormEvent } from "react";
import { apiJson } from "@/lib/hooks";
import type { PublicUser } from "@/lib/types";
import { LIBRARY_PHONE } from "@/lib/site";
import { LoginShell } from "@/components/LoginShell";
import { afterSignInPath } from "@/lib/redirects";
import { isPatron } from "@/lib/permissions";

function LoginForm() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const errorId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForgot, setShowForgot] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } = await apiJson<{ user: PublicUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      // Full page navigation (not client-side router.replace + refresh) so the
      // proxy middleware runs server-side and reads the freshly-set session cookie.
      // Students and faculty start on the 3D bookshelf; a book they picked
      // there first (?next=/borrow?isbn=…) still wins.
      window.location.assign(afterSignInPath(nextParam, isPatron(user)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in didn’t work. Check your email and password.");
    } finally {
      setBusy(false);
    }
  }

  const locked = busy;

  return (
    <form className="login-form" onSubmit={onSubmit} noValidate>
      <header className="login-form-header">
        <h2 className="login-form-title">Sign in</h2>
      </header>

      {error && (
        <div
          id={errorId}
          className="login-alert"
          role="alert"
          aria-live="assertive"
        >
          {error}
        </div>
      )}

      <div className="login-field">
        <label className="label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          className="field"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          required
          disabled={locked}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          placeholder="name@example.com"
        />
      </div>

      <div className="login-field">
        <label className="label" htmlFor="password">
          Password
        </label>
        <div className="login-password">
          <input
            id="password"
            className="field"
            type={showPassword ? "text" : "password"}
            name="password"
            autoComplete="current-password"
            required
            disabled={locked}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(error)}
            placeholder="Enter your password"
          />
          <button
            type="button"
            className="login-password-toggle"
            onClick={() => setShowPassword((v) => !v)}
            disabled={locked}
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <button
        type="submit"
        className="btn btn-primary login-submit"
        disabled={locked || !email.trim() || !password}
        aria-busy={busy}
      >
        {busy ? "Signing in…" : "Sign in"}
      </button>

      <p className="login-request">
        No account yet?{" "}
        <Link href="/request-account" className="login-link">
          Request an account
        </Link>
      </p>

      <div className="login-help">
        <button
          type="button"
          className="login-link"
          onClick={() => setShowForgot((v) => !v)}
          aria-expanded={showForgot}
        >
          Forgot password?
        </button>
        <span aria-hidden>·</span>
        <Link href="/catalog" className="login-link">
          Search for books
        </Link>
        <span aria-hidden>·</span>
        <Link href="/about" className="login-link">
          About &amp; privacy
        </Link>
      </div>

      {showForgot && (
        <div className="login-forgot" role="note">
          <p>
            For your safety, only the library desk can reset a password.
            Visit the desk or <a href={`tel:${LIBRARY_PHONE}`}>call the library desk</a>.
            A librarian will give you a new password to use for now.
          </p>
        </div>
      )}
    </form>
  );
}

export default function LoginPage() {
  return (
    <LoginShell>
      <Suspense fallback={<p className="login-form-subtitle">Loading sign-in…</p>}>
        <LoginForm />
      </Suspense>
    </LoginShell>
  );
}
