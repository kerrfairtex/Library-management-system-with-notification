import Image from "next/image";
import type { ReactNode } from "react";

function LoginBrand({ headline, support }: { headline: string; support: string }) {
  return (
    <div className="login-copy">
      <div className="login-seals">
        <div className="login-seal">
          <Image src="/brand/trac-logo-192.png" alt="Tawi-Tawi Regional Agricultural College seal" width={96} height={96} priority className="login-seal-image" />
        </div>
        <span className="login-seals-divider" aria-hidden />
        <div className="login-seal">
          <Image src="/branding/seal-192.png" alt="TRAC Library seal" width={96} height={96} priority className="login-seal-image" />
        </div>
      </div>
      <p className="brand login-brand">TRAC LIBRARY</p>
      <p className="login-institute">Tawi-Tawi Regional Agricultural College</p>
      <h1 className="display login-headline">{headline}</h1>
      <p className="login-support">{support}</p>
    </div>
  );
}

/** The photo backdrop, seals and panel shared by Sign in and Request an account. */
export function LoginShell({
  children,
  headline = "Library desk access",
  support = "Find books, borrow and return, and get due date reminders.",
  wide = false,
}: {
  children: ReactNode;
  headline?: string;
  support?: string;
  /** A wider form column, for long forms such as Request an account. */
  wide?: boolean;
}) {
  // No "3D bookshelf" link here: the bookshelf is the site's home page.
  return (
    <>
      <main className="login-page">
        <div className="login-atmosphere" aria-hidden>
          <Image src="/branding/trac-library-building.jpg" alt="" fill priority sizes="100vw" className="login-bg-blur" />
          <div className="login-bg-photo">
            <Image src="/branding/trac-library-building.jpg" alt="" fill priority sizes="100vw" className="login-bg-img" />
          </div>
          <div className="login-atmosphere-veil" />
          <div className="login-atmosphere-grain" />
        </div>

        <section className={`login-stage${wide ? " login-stage--wide" : ""}`}>
          <LoginBrand headline={headline} support={support} />
          <div className="login-panel">{children}</div>
        </section>
      </main>
    </>
  );
}
