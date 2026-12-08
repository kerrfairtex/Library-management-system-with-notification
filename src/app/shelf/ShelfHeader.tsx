"use client";

import { useEffect, useId, useRef, useState } from "react";
import { siteConfig } from "./site-config";

/** `borrower`: students and faculty, whose page is "My library", not the desk. */
type Viewer = { name: string; borrower: boolean };

/**
 * Fixed top bar of the 3D shelf: the college logo and library seal + "TRAC
 * Library" lockup on the left; Sign up (request an account) and Sign in, or
 * the signed-in account menu, on the right.
 *
 * Sign-in state comes from GET /api/auth/me on this origin. It renders
 * "Sign in" straight away and swaps to the account menu only when that
 * request says someone is signed in, so the button is never shown in a
 * faded "loading" state.
 */
export function ShelfHeader({
  logoSrc,
  collegeLogoSrc,
  signInHref,
  signUpHref,
  deskHref,
  signOutAction,
}: {
  logoSrc: string;
  /** College logo shown before the library seal (hidden on narrow phones). */
  collegeLogoSrc?: string;
  signInHref: string;
  /** "Request an account" page; a librarian approves it at the desk. */
  signUpHref?: string;
  deskHref: string;
  signOutAction: string;
}) {
  const [viewer, setViewer] = useState<Viewer | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: { name?: string; role?: string } | null } | null) => {
        const name = data?.user?.name?.trim();
        const role = data?.user?.role ?? "";
        const borrower = role === "student" || role === "faculty" || role === "teacher";
        if (!cancelled && name) setViewer({ name, borrower });
      })
      .catch(() => {
        /* offline or not signed in: keep "Sign in" */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <header className="site-header">
      <div className="site-header__brand">
        {collegeLogoSrc && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size logo, no optimisation needed */}
            <img className="site-header__seal site-header__seal--college" src={collegeLogoSrc} alt="" width={64} height={64} />
          </>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size seal, no optimisation needed */}
        <img className="site-header__seal" src={logoSrc} alt="" width={64} height={64} />
        <p className="site-header__lockup">
          <span className="site-header__name">{siteConfig.headerName}</span>
          <span className="site-header__divider" aria-hidden="true" />
          <span className="site-header__tagline">{siteConfig.headerTagline}</span>
        </p>
      </div>

      {viewer ? (
        <AccountMenu name={viewer.name} borrower={viewer.borrower} deskHref={deskHref} signOutAction={signOutAction} />
      ) : (
        <div className="site-header__actions">
          {signUpHref && (
            <a className="shelf-btn shelf-btn--quiet" href={signUpHref} title="Request a library account">
              Sign up
            </a>
          )}
          <a className="shelf-btn" href={signInHref}>
            <UserIcon />
            <span>Sign in</span>
          </a>
        </div>
      )}
    </header>
  );
}

function AccountMenu({
  name,
  borrower,
  deskHref,
  signOutAction,
}: {
  name: string;
  borrower: boolean;
  deskHref: string;
  signOutAction: string;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="account" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="account__button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="account__avatar" aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className="account__name">{name}</span>
        <span className="sr-only">: account menu</span>
      </button>
      {open && (
        <div className="account__menu" id={menuId}>
          <a className="account__item" href={deskHref}>
            {borrower ? "My library" : "Open library desk"}
          </a>
          <form action={signOutAction} method="post">
            <button type="submit" className="account__item">
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function UserIcon() {
  return (
    <svg
      className="shelf-btn__icon"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="8" cy="5.5" r="2.75" />
      <path d="M2.75 14c.6-2.6 2.75-4.25 5.25-4.25S12.65 11.4 13.25 14" />
    </svg>
  );
}
