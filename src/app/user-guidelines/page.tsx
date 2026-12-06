import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { LIBRARY_PHONE } from "@/lib/site";

export const metadata: Metadata = {
  title: "User guidelines",
  description:
    "Complete user guide for TRAC Library Management System: dashboards, book list, borrowing and returns, reservations, fines, notifications, and more.",
};

/*
 * Public user guidelines page — renders the markdown guide as a styled HTML page.
 * Source of truth: docs/USER_GUIDE.md
 * Route: /user-guidelines
 */

export default function UserGuidelinesPage() {
  return (
    <div style={{ minHeight: "100vh", background: "var(--mist)", fontFamily: "var(--font-body), sans-serif", color: "var(--ink)" }}>
      <PublicHeader
        links={[
          { href: "/about", label: "About & privacy" },
          { href: "/catalog", label: "Books" },
          { href: "/shelf", label: "3D bookshelf" },
        ]}
      />

      {/* ── Hero ──────────────────────────────────────────────── */}
      <div style={{ background: "linear-gradient(135deg, var(--jade-deep) 0%, var(--jade-deep) 100%)", color: "#fff", padding: "3.5rem 1.5rem 3rem" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <p style={{ fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", opacity: 0.8, margin: "0 0 0.75rem" }}>
            TRAC Library Management System
          </p>
          <h1 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "clamp(1.9rem, 4vw, 3rem)", margin: "0 0 0.75rem", letterSpacing: "-0.02em" }}>
            User Guidelines
          </h1>
          <p style={{ fontSize: "1.05rem", opacity: 0.88, maxWidth: "56ch", margin: "0 0 1.25rem", lineHeight: 1.5 }}>
            Step-by-step instructions for students, librarians, and administrators of the Tawi-Tawi Regional Agricultural College library in Bongao, Tawi-Tawi.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
            <Link href="/login" style={{ background: "#fff", color: "var(--jade-deep)", padding: "0.55rem 1.25rem", borderRadius: 10, fontWeight: 700, fontSize: "0.92rem", textDecoration: "none" }}>
              Sign in to the desk →
            </Link>
            <Link href="/shelf" style={{ background: "rgba(255,255,255,0.18)", color: "#fff", padding: "0.55rem 1.25rem", borderRadius: 10, fontWeight: 700, fontSize: "0.92rem", textDecoration: "none" }}>
              Browse 3D Bookshelf →
            </Link>
          </div>
        </div>
      </div>

      {/* ── Quick Nav ──────────────────────────────────────────── */}
      <div style={{ background: "#fff", borderBottom: "1px solid rgba(18,36,31,0.1)", padding: "0.75rem 1.5rem" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", gap: "1.5rem", overflowX: "auto", fontSize: "0.85rem", flexWrap: "wrap" }}>
          {[
            ["3. Authentication", "#authentication"],
            ["4. Student Journey", "#student-journey"],
            ["5. Librarian Journey", "#librarian-journey"],
            ["6. Admin Journey", "#admin-journey"],
            ["8. Book list", "#catalog"],
            ["9. Members", "#members"],
            ["11. Lend a book", "#check-out"],
            ["12. Return a book", "#check-in"],
            ["14. Reservations", "#holds"],
            ["15. Fines", "#fines"],
            ["16. My borrowed books", "#my-loans"],
            ["17. Notifications", "#notifications"],
            ["19. User Admin", "#user-admin"],
            ["21. 3D Bookshelf", "#3d-bookshelf"],
            ["22. Forms Reference", "#forms-reference"],
            ["24. Status Badges", "#status-badges"],
            ["27. Troubleshooting", "#troubleshooting"],
          ].map(([label, href]) => (
            <a key={href} href={href} style={{ color: "var(--jade-deep)", fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap" }}>
              {label}
            </a>
          ))}
        </div>
      </div>

      {/* ── Main content ────────────────────────────────────────── */}
      <main id="main" style={{ maxWidth: 1200, margin: "0 auto", padding: "2.5rem 1.5rem 4rem", display: "grid", gridTemplateColumns: "1fr", gap: "2rem" }}>

        {/* ─ Section 1: About ─ */}
        <section id="about" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            1. About TRAC Library
          </h2>
          <p style={{ lineHeight: 1.7, margin: "0.75rem 0" }}>
            <strong>TRAC Library</strong> is the web-based Library Management System of the <strong>Tawi-Tawi Regional Agricultural College</strong>, Bongao, Tawi-Tawi, Philippines. It digitizes adding books, borrowing and returns, reservations, fines, and borrower notifications, and includes an interactive 3D bookshelf.
          </p>
          <div style={{ background: "var(--mist)", borderRadius: 12, padding: "1rem 1.25rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem", marginTop: "1rem" }}>
            {[
              ["Roles", "Student · Librarian · Admin"],
              ["Stack", "Next.js · React 19 · TypeScript"],
              ["Database", "Supabase PostgreSQL"],
              ["Sign in", "Email and password; new borrowers request an account"],
            ].map(([k, v]) => (
              <div key={k}>
                <p style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-soft)", margin: "0 0 0.2rem" }}>{k}</p>
                <p style={{ margin: 0, fontSize: "0.9rem" }}>{v}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ─ Section 2: Getting Started ─ */}
        <section id="getting-started" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            2. Getting Started
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            Open <Link href="https://trac-library-bookshelf.vercel.app" style={{ color: "var(--jade-deep)", fontWeight: 600 }}>trac-library-bookshelf.vercel.app</Link> in a browser. The <strong>3D Bookshelf</strong> (<Link href="/shelf" style={{ color: "var(--jade-deep)" }}>/shelf</Link>) is accessible without signing in. The <strong>Library Desk</strong> (all other pages) requires sign-in.
          </p>
          <p style={{ marginTop: "0.75rem", lineHeight: 1.7 }}>
            <strong>Default credentials:</strong>
          </p>
          <div style={{ background: "#fff", border: "1px solid rgba(18,36,31,0.1)", borderRadius: 12, padding: "1rem 1.25rem", marginTop: "0.5rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {[
              ["Student", "student@gmail.com", "student123"],
              ["Librarian", "librarian@gmail.com", "librarian123"],
              ["Admin", "admin@gmail.com", "admin123"],
            ].map(([role, email, pw]) => (
              <div key={role} style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontWeight: 700, minWidth: 90, color: "var(--jade-deep)" }}>{role}:</span>
                <code style={{ background: "var(--mist)", padding: "0.2rem 0.6rem", borderRadius: 6, fontSize: "0.88rem" }}>{email}</code>
                <code style={{ background: "var(--mist)", padding: "0.2rem 0.6rem", borderRadius: 6, fontSize: "0.88rem" }}>{pw}</code>
              </div>
            ))}
          </div>
        </section>

        {/* ─ Section 3: Authentication ─ */}
        <section id="authentication" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            3. Authentication
          </h2>

          <h3 id="login-email" style={{ fontSize: "1.05rem", fontWeight: 700, margin: "1.25rem 0 0.5rem" }}>3.1 Sign In — Email &amp; Password</h3>
          <p style={{ lineHeight: 1.7 }}>Open <Link href="/login" style={{ color: "var(--jade-deep)" }}>/login</Link>. Enter your email and password, then click <strong>Sign in</strong>. The page shows accessible error messages if sign-in fails.</p>

          <h3 id="request-account" style={{ fontSize: "1.05rem", fontWeight: 700, margin: "1.25rem 0 0.5rem" }}>3.2 Request an Account</h3>
          <p style={{ lineHeight: 1.7 }}>New students, faculty and teachers click <strong>Request an account</strong> on the sign-in page (<Link href="/request-account" style={{ color: "var(--jade-deep)" }}>/request-account</Link>). They fill in their name, email, ID number, department (and course, year and section for students) and choose a password. There is no Google sign-in, so only people the library has checked get an account.</p>

          <h3 id="pending-account" style={{ fontSize: "1.05rem", fontWeight: 700, margin: "1.25rem 0 0.5rem" }}>3.3 Waiting for Approval</h3>
          <p style={{ lineHeight: 1.7 }}>A request can&apos;t sign in yet. The borrower brings their school ID to the library desk; a librarian compares it with the request and clicks <strong>Approve</strong> under <strong>Account requests</strong> at <Link href="/staff" style={{ color: "var(--jade-deep)" }}>/staff</Link>. Their borrower record turns on at the same time. An admin can <strong>Reject</strong> a request that can&apos;t be checked.</p>

          <h3 id="logout" style={{ fontSize: "1.05rem", fontWeight: 700, margin: "1.25rem 0 0.5rem" }}>3.4 Logging Out</h3>
          <p style={{ lineHeight: 1.7 }}>Click <strong>Log out</strong> in the sidebar footer or account dropdown. The session cookie is cleared and you are redirected to <Link href="/login" style={{ color: "var(--jade-deep)" }}>/login</Link>.</p>
        </section>

        {/* ─ Section 4: Student Journey ─ */}
        <section id="student-journey" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            4. Student User Journey
          </h2>
          <p style={{ lineHeight: 1.7 }}>Students sign in and land on the <strong>Student Dashboard</strong> at <Link href="/" style={{ color: "var(--jade-deep)" }}>/</Link>.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.4rem" }}>What you see on the Student Dashboard</h3>
          <ul style={{ lineHeight: 1.8, paddingLeft: "1.25rem", margin: "0.5rem 0" }}>
            <li><strong>Books</strong> — how many titles the library has</li>
            <li><strong>Unread alerts</strong> — notification count badge</li>
            <li><strong>Academic Shelves</strong> — browse-by-genre horizontal shelf rows with availability badges</li>
            <li><strong>Access Summary</strong> — what you can do as a student</li>
            <li><strong>Alert Feed</strong> — recent notifications with type badges</li>
          </ul>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.4rem" }}>Common student tasks</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.6rem", marginTop: "0.5rem" }}>
            {[
              ["Browse 3D shelf", "/shelf"],
              ["Find books", "/books"],
              ["View my record", "/my-loans"],
              ["Read alerts", "/notifications"],
              ["Reserve a book", "/borrow?isbn=..."],
              ["Update profile", "/profile"],
            ].map(([task, href]) => (
              <div key={href} style={{ background: "#fff", border: "1px solid rgba(18,36,31,0.1)", borderRadius: 10, padding: "0.65rem 0.9rem" }}>
                <p style={{ fontWeight: 600, margin: "0 0 0.15rem", fontSize: "0.9rem" }}>{task}</p>
                <code style={{ fontSize: "0.78rem", color: "var(--jade-deep)" }}>{href}</code>
              </div>
            ))}
          </div>
        </section>

        {/* ─ Section 5: Librarian Journey ─ */}
        <section id="librarian-journey" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            5. Librarian User Journey
          </h2>
          <p style={{ lineHeight: 1.7 }}>Librarians manage books, members, borrowing and returns, reservations, fines, and reports. They cannot manage user accounts or member records.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.4rem" }}>Librarian Dashboard stats</h3>
          <ul style={{ lineHeight: 1.8, paddingLeft: "1.25rem", margin: "0.5rem 0" }}>
            <li><strong>Copies in stock</strong> — total copies across all books</li>
            <li><strong>Active members</strong> — total registered members</li>
            <li><strong>Books out</strong> — borrowed books; overdue count shown as hint</li>
            <li><strong>Unread alerts</strong> — notification count</li>
          </ul>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.4rem" }}>Daily tasks</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "0.6rem", marginTop: "0.5rem" }}>
            {[
              ["Lend a book", "/circulation/checkout"],
              ["Return a book", "/circulation/checkin"],
              ["Extend a due date", "/loans → Extend"],
              ["Manage reservations", "/holds"],
              ["Manage fines", "/fines"],
              ["Add / edit books", "/books"],
              ["View reports", "/reports"],
              ["View notifications", "/notifications"],
            ].map(([task, dest]) => (
              <div key={dest} style={{ background: "#fff", border: "1px solid rgba(18,36,31,0.1)", borderRadius: 10, padding: "0.65rem 0.9rem" }}>
                <p style={{ fontWeight: 600, margin: "0 0 0.15rem", fontSize: "0.9rem" }}>{task}</p>
                <code style={{ fontSize: "0.78rem", color: "var(--jade-deep)" }}>{dest}</code>
              </div>
            ))}
          </div>
        </section>

        {/* ─ Section 6: Admin Journey ─ */}
        <section id="admin-journey" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            6. Administrator User Journey
          </h2>
          <p style={{ lineHeight: 1.7 }}>Admins have everything a librarian has, plus member management, user account administration, and pending account approval.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.4rem" }}>Admin-only tasks</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.6rem", marginTop: "0.5rem" }}>
            {[
              ["Create user account", "/staff → Add user"],
              ["Approve an account request", "/staff → Approve"],
              ["Change user role", "/staff → Edit, Make librarian or Make admin"],
              ["Delete user account", "/staff → Delete"],
              ["Add borrower", "/members → Add borrower"],
              ["Edit / activate / deactivate member", "/members → Edit"],
              ["Delete member", "/members → Delete"],
            ].map(([task, dest]) => (
              <div key={dest} style={{ background: "#fff", border: "1px solid rgba(18,36,31,0.1)", borderRadius: 10, padding: "0.65rem 0.9rem" }}>
                <p style={{ fontWeight: 600, margin: "0 0 0.15rem", fontSize: "0.9rem" }}>{task}</p>
                <code style={{ fontSize: "0.78rem", color: "var(--jade-deep)" }}>{dest}</code>
              </div>
            ))}
          </div>
        </section>

        {/* ─ Section 7: Dashboard ─ */}
        <section id="dashboard" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            7. Dashboard &amp; Navigation
          </h2>
          <p style={{ lineHeight: 1.7 }}>Every library desk page shares one layout: a slim header with a menu grouped by task, shown as a sidebar on wide screens and as a slide-over menu on phones and tablets. The sign-in page, the public book list and this guide sit outside the desk.</p>
          <p style={{ lineHeight: 1.7, marginTop: "0.75rem" }}>The header has a <strong>notification bell</strong> that shows the unread count and a preview, and an account menu with My profile and Log out. When the 3D bookshelf is set up, the menu links to it (<Link href="/shelf" style={{ color: "var(--jade-deep)" }}>/shelf</Link>).</p>
        </section>

        {/* ─ Section 8: Book list ─ */}
        <section id="catalog" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            8. Book list
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/books" style={{ color: "var(--jade-deep)" }}>/books</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Search filters across title, author, ISBN, genre, category, shelf location, and call number simultaneously. The table shows availability as a green badge (available) or red badge (unavailable).</p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Librarians and admins see <strong>Add book</strong>, <strong>Edit</strong>, and <strong>Delete</strong> buttons. The book form has fields for title, author, ISBN, genre, category (with suggestions), shelf location, call number, total copies, and published year.</p>
          <div style={{ background: "#fff", border: "1px solid rgba(18,36,31,0.1)", borderRadius: 12, padding: "1rem 1.25rem", marginTop: "1rem" }}>
            <p style={{ fontWeight: 700, margin: "0 0 0.5rem" }}>Book form fields</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "0.4rem", fontSize: "0.88rem" }}>
              {["Title *", "Author *", "ISBN *", "Genre *", "Category", "Shelf location", "Call number", "Total copies *", "Year *"].map(f => (
                <span key={f} style={{ background: "var(--mist)", padding: "0.25rem 0.6rem", borderRadius: 6 }}>{f}</span>
              ))}
            </div>
          </div>
        </section>

        {/* ─ Section 9: Members ─ */}
        <section id="members" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            9. Students &amp; Members
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/members" style={{ color: "var(--jade-deep)" }}>/members</Link> <span style={{ opacity: 0.6 }}>(admin only)</span>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Filter by type: All, Student, Faculty, Teacher, Staff. Search by name, email, phone, student ID, or grade. The table shows student ID and grade only when type=student. Email is immutable when editing. Activation/deactivation preserves member history.</p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>
            Librarians can add, edit, activate and deactivate members. Only an admin can delete a member or link one to a login account.
          </p>
        </section>

        {/* ─ Section 10: Borrow & return page ─ */}
        <section id="circulation-hub" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            10. Borrow & return page
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/circulation" style={{ color: "var(--jade-deep)" }}>/circulation</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Three cards. Desk actions: Lend, Return, Extend, and Quick add book (opens the Book list with the Add book form). Desk shortcuts: borrowed books, reservations &amp; requests, fines, borrowers. Overdue &amp; reports: overdue borrowed books, reports, notifications.</p>
        </section>

        {/* ─ Section 11: Lend a book ─ */}
        <section id="check-out" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            11. Lend a book
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/circulation/checkout" style={{ color: "var(--jade-deep)" }}>/circulation/checkout</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>The lending desk uses a three-step flow:</p>
          <ol style={{ lineHeight: 1.8, paddingLeft: "1.25rem", margin: "0.5rem 0" }}>
            <li><strong>Select borrower</strong> — type name or student ID in the scan bar; a borrower table appears; click <em>Select</em> on the correct row.</li>
            <li><strong>Select book</strong> — with a borrower selected, type a title or ISBN in the same scan bar; a book table appears with availability counts; click <em>Lend</em>.</li>
            <li><strong>Confirm</strong> — a success chip appears showing the title and due date; the borrower&apos;s current borrowed books table updates.</li>
          </ol>
          <p style={{ lineHeight: 1.7 }}><strong>Days to borrow</strong> is chosen from a dropdown: 7, 14, 21, or 30 days. The borrower book limit is <strong>3 borrowed books</strong> — attempting a 4th shows an error: <em>{"\u201cThis borrower already has the most books allowed (3).\u201d"}</em></p>
        </section>

        {/* ─ Section 12: Return a book ─ */}
        <section id="check-in" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            12. Return a book
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/circulation/checkin" style={{ color: "var(--jade-deep)" }}>/circulation/checkin</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Type or scan a barcode, ISBN, or book title in the scan bar, then press Enter or click <strong>Return</strong>. The borrowed book is found and returned. A confirmation row appears in the results table showing whether the item was returned on time (green) or was overdue (red).</p>
        </section>

        {/* ─ Section 13: Extending due dates ─ */}
        <section id="renewals" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            13. Extending due dates
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/loans" style={{ color: "var(--jade-deep)" }}>/loans</Link> — click <strong>Extend</strong> in the Actions column.
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Borrowers can also extend a book themselves with the <strong>Extend</strong> button on <Link href="/my-loans" style={{ color: "var(--jade-deep)" }}>/my-loans</Link>. Each account type can extend only a set number of times, and not at all while they owe more than the fine limit.</p>
        </section>

        {/* ─ Section 14: Reservations ─ */}
        <section id="holds" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            14. Reservations
          </h2>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.4rem" }}>14.1 Staff reservation list</h3>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/holds" style={{ color: "var(--jade-deep)" }}>/holds</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Table shows priority (#1 is next), title, borrower, date placed, and status chip. Actions: <strong>Fulfill</strong> (staff marks the reservation as fulfilled) or <strong>Cancel</strong>.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.4rem" }}>14.2 Student reservation from the 3D shelf</h3>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/borrow" style={{ color: "var(--jade-deep)" }}>/borrow?isbn=...</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Students use the <strong>Borrow this book</strong> button on the 3D Bookshelf. If copies are available, a message prompts them to visit the desk. If all copies are out, they can reserve a book. On success: <em>{"\u201cReserved. You are #N in line.\u201d"}</em></p>
        </section>

        {/* ─ Section 15: Fines ─ */}
        <section id="fines" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            15. Fines
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/fines" style={{ color: "var(--jade-deep)" }}>/fines</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>The <strong>Total outstanding</strong> card shows the sum of all unsettled fines in large red text. Use <strong>Show settled</strong> to include resolved fines. Each row has <strong>Mark paid</strong> (settles the fine) or <strong>Waive</strong> (cancels it without payment). Overdue fines are calculated at <strong>₱5.00 per day</strong>.</p>
        </section>

        {/* ─ Section 16: My borrowed books ─ */}
        <section id="my-loans" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            16. My borrowed books
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/my-loans" style={{ color: "var(--jade-deep)" }}>/my-loans</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Self-service record showing current borrowed books, reservations waiting, and outstanding fines. Three summary cards at the top. Each book has an <strong>Extend</strong> button while extensions are left. Fine payments are settled in person at the library desk.</p>
        </section>

        {/* ─ Section 17: Notifications ─ */}
        <section id="notifications" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            17. Notifications
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/notifications" style={{ color: "var(--jade-deep)" }}>/notifications</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Filter with <strong>All</strong> or <strong>Unread</strong>. Click <strong>Mark all read</strong> to dismiss everything. Per-item <strong>Mark read</strong> clears the unread badge. The notification bell in the top bar auto-refreshes every 20 seconds. Verified notification types: overdue, hold_ready, pending_approval, due_soon, returned, renewed, checked_out, book_added, member_added, low_stock.</p>
        </section>

        {/* ─ Section 18: Reports ─ */}
        <section id="reports" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            18. Reports
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/reports" style={{ color: "var(--jade-deep)" }}>/reports</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}><strong>Read-only fixed dashboard</strong> — not a customizable report builder. Shows: book stats (titles/copies/on shelf), lending stats (out now/all-time/overdue), borrower stats (total/active), the 5 most borrowed books, and top 5 borrowers.</p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Top lists show the five highest titles and borrowers.</p>
        </section>

        {/* ─ Section 19: User Admin ─ */}
        <section id="user-admin" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            19. User Administration
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/staff" style={{ color: "var(--jade-deep)" }}>/staff</Link> <span style={{ opacity: 0.6 }}>(admin only)</span>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}><strong>Account requests</strong> section lists people who asked for an account. Check their school ID first. Each has <strong>Approve</strong> (activates) and <strong>Reject</strong> (deletes) buttons. The users table shows role badges, role descriptions, and context-sensitive action buttons. Protections: cannot delete yourself; cannot demote the last admin; cannot delete the last admin. Email is immutable when editing.</p>
        </section>

        {/* ─ Section 20: Profile ─ */}
        <section id="profile" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            20. Profile &amp; Password
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/profile" style={{ color: "var(--jade-deep)" }}>/profile</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Shows account details (name, email, role, member since). <strong>Change display name</strong>: enter a new name and click Save name. <strong>Change password</strong>: enter new password + confirm; both must match; minimum 8 characters; success clears both fields.</p>
        </section>

        {/* ─ Section 21: 3D Bookshelf ─ */}
        <section id="3d-bookshelf" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            21. 3D Bookshelf
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/shelf" style={{ color: "var(--jade-deep)" }}>/shelf</Link> — no authentication required
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Three.js WebGL 3D bookshelf loaded client-side only. Users can orbit (drag), zoom (scroll/pinch), and reset view. Each book shows title, author, genre, and availability chip. Click <strong>Borrow this book</strong> to open <Link href="/borrow" style={{ color: "var(--jade-deep)" }}>/borrow?isbn=...</Link> with the correct book pre-selected.</p>
        </section>

        {/* ─ Section 22: Forms Reference ─ */}
        <section id="forms-reference" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            22. Forms &amp; Fields Reference
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead>
                <tr style={{ background: "var(--jade-deep)", color: "#fff" }}>
                  {["Form / Page", "Field", "Req?", "Type", "Role", "Notes"].map(h => (
                    <th key={h} style={{ padding: "0.5rem 0.75rem", textAlign: "left", fontWeight: 600 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["Login /login", "Email", "Yes", "email", "All", "aria-invalid on error"],
                  ["Login /login", "Password", "Yes", "password", "All", "Show/Hide toggle"],
                  ["Book /books", "Title", "Yes", "text", "Librarian/Admin", ""],
                  ["Book /books", "Author", "Yes", "text", "Librarian/Admin", ""],
                  ["Book /books", "ISBN", "Yes", "text", "Librarian/Admin", ""],
                  ["Book /books", "Genre", "Yes", "text", "Librarian/Admin", ""],
                  ["Book /books", "Category", "No", "text (datalist)", "Librarian/Admin", "Default: General"],
                  ["Book /books", "Shelf location", "No", "text", "Librarian/Admin", ""],
                  ["Book /books", "Call number", "No", "text", "Librarian/Admin", "Spine label"],
                  ["Book /books", "Total copies", "Yes", "number (min=1)", "Librarian/Admin", ""],
                  ["Book /books", "Year", "Yes", "number (1000–2100)", "Librarian/Admin", ""],
                  ["Member /members", "Borrower type", "Yes", "select", "Admin", "Student/Faculty/Teacher/Staff"],
                  ["Member /members", "Full name", "Yes", "text", "Admin", ""],
                  ["Member /members", "Email", "Yes", "email", "Admin", "Immutable when editing"],
                  ["Member /members", "Phone", "Yes", "text", "Admin", ""],
                  ["Member /members", "Student ID", "Cond.", "text", "Admin", "Required if type=student"],
                  ["Member /members", "Grade", "No", "text", "Admin", "Only if type=student"],
                  ["Lend /loans modal", "Book", "Yes", "select", "Librarian/Admin", "Only available books"],
                  ["Lend /loans modal", "Student/member", "Yes", "select", "Librarian/Admin", "Only active members"],
                  ["Lend /loans modal", "Days", "Yes", "number (1–60)", "Librarian/Admin", ""],
                  ["User /staff", "Name", "Yes", "text", "Admin", ""],
                  ["User /staff", "Email", "Yes", "email", "Admin", "Immutable when editing"],
                  ["User /staff", "Role", "Yes", "select", "Admin", "Student/Librarian/Admin"],
                  ["User /staff", "Password", "Yes*", "password", "Admin", "Min 8 chars; optional on edit"],
                  ["Profile /profile", "New name", "Yes", "text", "All", ""],
                  ["Profile /profile", "New password", "Yes", "password", "All", "Min 8 chars"],
                  ["Profile /profile", "Confirm password", "Yes", "password", "All", "Must match new password"],
                  ["Return /circulation/checkin", "Scan item", "Yes", "text", "Librarian/Admin", "ISBN or title fragment"],
                ].map((row, i) => (
                  <tr key={i} style={{ background: i % 2 === 0 ? "#fff" : "var(--mist)", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                    {row.map((cell, j) => (
                      <td key={j} style={{ padding: "0.45rem 0.75rem" }}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ─ Section 23: Buttons Reference ─ */}
        <section id="buttons-reference" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            23. Buttons &amp; Actions Reference
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead>
                <tr style={{ background: "var(--jade-deep)", color: "#fff" }}>
                  {["Button", "Location", "Role", "Result"].map(h => (
                    <th key={h} style={{ padding: "0.5rem 0.75rem", textAlign: "left", fontWeight: 600 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["Request an account", "/login", "All", "Opens the account request form"],
                  ["Sign in to desk", "/login", "All", "Authenticates account"],
                  ["Add book", "/books", "Librarian/Admin", "Opens Add Book modal"],
                  ["Edit (book)", "/books", "Librarian/Admin", "Opens Edit Book modal"],
                  ["Delete (book)", "/books", "Librarian/Admin", "window.confirm → DELETE"],
                  ["Add student/member", "/members", "Admin", "Opens Add Member modal"],
                  ["Activate / Deactivate", "/members", "Admin", "PATCH active status"],
                  ["Lend", "/circulation/checkout", "Librarian/Admin", "Lends the book"],
                  ["Return", "/circulation/checkin", "Librarian/Admin", "Marks the book returned"],
                  ["Extend", "/loans", "Librarian/Admin", "Extends due date"],
                  ["Return", "/loans", "Librarian/Admin", "Marks the book returned"],
                  ["Fulfill (reservation)", "/holds", "Staff", "Marks reservation fulfilled"],
                  ["Cancel (reservation)", "/holds", "Staff", "Cancels reservation"],
                  ["Mark paid (fine)", "/fines", "Staff", "Settles fine"],
                  ["Waive (fine)", "/fines", "Staff", "Cancels fine"],
                  ["Approve (pending user)", "/staff", "Admin", "Activates account"],
                  ["Reject (pending user)", "/staff", "Admin", "Deletes pending account"],
                  ["Make librarian / Make admin", "/staff", "Admin", "Changes user role"],
                  ["Save name", "/profile", "All", "Updates display name"],
                  ["Change password", "/profile", "All", "Updates password"],
                  ["Reserve a book", "/borrow", "Student", "POSTs reservation"],
                  ["Borrow this book", "/shelf", "All", "Navigates to /borrow"],
                  ["Mark all read", "/notifications", "All", "PATCHes all notifications"],
                  ["Try again", "/error", "All", "Calls error boundary reset()"],
                ].map((row, i) => (
                  <tr key={i} style={{ background: i % 2 === 0 ? "#fff" : "var(--mist)", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                    {row.map((cell, j) => (
                      <td key={j} style={{ padding: "0.45rem 0.75rem" }}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ─ Section 24: Status Badges ─ */}
        <section id="status-badges" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            24. Status &amp; Badge Reference
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "0.75rem" }}>
            {[
              { label: "Member — active", tone: "background:var(--ok-soft);color:var(--jade-deep)", note: "Can borrow and reserve books" },
              { label: "Member — inactive", tone: "background:var(--warn-soft);color:var(--warn)", note: "Account suspended" },
              { label: "Borrowed book — active", tone: "background:var(--info-soft);color:var(--info)", note: "Borrowed, not yet due" },
              { label: "Borrowed book — returned", tone: "background:var(--neutral-soft);color:var(--ink-muted)", note: "Item returned" },
              { label: "Borrowed book — overdue", tone: "background:var(--danger-soft);color:var(--danger)", note: "Past due date" },
              { label: "Reservation — pending", tone: "background:var(--warn-soft);color:var(--warn)", note: "Waiting in queue" },
              { label: "Reservation — ready", tone: "background:var(--ok-soft);color:var(--ok)", note: "Ready for pickup" },
              { label: "Reservation — fulfilled", tone: "background:var(--neutral-soft);color:var(--ink-muted)", note: "Reservation completed" },
              { label: "Fine — outstanding", tone: "background:var(--danger-soft);color:var(--danger);font-weight:700", note: "Amount due in red" },
              { label: "Fine — settled", tone: "background:var(--neutral-soft);color:var(--ink-muted)", note: "Marked paid or waived" },
              { label: "Book — available", tone: "background:var(--ok-soft);color:var(--ok)", note: "Copies in stock" },
              { label: "Book — unavailable", tone: "background:var(--danger-soft);color:var(--danger)", note: "All copies out" },
              { label: "Notification — overdue", tone: "background:var(--danger-soft);color:var(--danger)", note: "Overdue alert" },
              { label: "Notification — due_soon", tone: "background:var(--warn-soft);color:var(--warn)", note: "Due within 3 days" },
              { label: "Notification — returned", tone: "background:var(--ok-soft);color:var(--jade-deep)", note: "Book returned" },
            ].map(item => (
              <div key={item.label} style={{ background: "#fff", border: "1px solid rgba(18,36,31,0.1)", borderRadius: 10, padding: "0.75rem 1rem" }}>
                <span style={{ display: "inline-block", padding: "0.15rem 0.6rem", borderRadius: 999, fontSize: "0.8rem", fontWeight: 600, ...item.tone.split(";")[0].includes("background") ? {background: item.tone.split(";")[0].split(":")[1], color: item.tone.split(";")[1]?.split(":")[1]} : {} }}>
                  {item.label}
                </span>
                <p style={{ margin: "0.3rem 0 0", fontSize: "0.82rem", color: "var(--ink-muted)" }}>{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ─ Section 25: Error Messages ─ */}
        <section id="error-messages" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            25. Error &amp; Success Messages
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead>
                <tr style={{ background: "var(--jade-deep)", color: "#fff" }}>
                  {["Context", "Condition", "Message"].map(h => (
                    <th key={h} style={{ padding: "0.5rem 0.75rem", textAlign: "left", fontWeight: 600 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["Login", "Invalid credentials", "Invalid email or password."],
                  ["Login", "Account request not yet approved", "Your account is waiting for a librarian to approve it. Bring your school ID to the library desk."],
                  ["Login", "Rate limited", "Too many login attempts. Try again later."],
                  ["Lend", "Success", "Lent \"Title\" — due [date]."],
                  ["Lend", "Too many books", "Borrower already has the maximum of 3 borrowed books."],
                  ["Return", "Success", "Returned \"Title\" from [borrower]."],
                  ["Return", "Book not found", "No item matches 'X'."],
                  ["Return", "Not borrowed", "Title is not borrowed right now."],
                  ["Reservation", "Placed", "Reserved. You are #N in line."],
                  ["Profile name", "Success", "Name updated successfully."],
                  ["Profile password", "Success", "Password changed successfully."],
                  ["Profile password", "Mismatch", "Passwords do not match."],
                ].map((row, i) => (
                  <tr key={i} style={{ background: i % 2 === 0 ? "#fff" : "var(--mist)", borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
                    {row.map((cell, j) => (
                      <td key={j} style={{ padding: "0.45rem 0.75rem" }}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ─ Section 26: About & Privacy ─ */}
        <section id="about-privacy" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            26. About &amp; Privacy
          </h2>
          <p style={{ lineHeight: 1.7 }}>
            <strong>Route:</strong> <Link href="/about" style={{ color: "var(--jade-deep)" }}>/about</Link>
          </p>
          <p style={{ lineHeight: 1.7, marginTop: "0.5rem" }}>Contains: system description, feature list, who can use it, borrowing rules at a glance, contact details (the library desk phone), and the full privacy policy (8 sections: information collected, use, what we do NOT do, cookies, data sharing, retention & rights, security, changes & contact).</p>
        </section>

        {/* ─ Section 27: Troubleshooting ─ */}
        <section id="troubleshooting" style={{ scrollMarginTop: 70 }}>
          <h2 style={{ fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.6rem", margin: "0 0 0.75rem", letterSpacing: "-0.02em", borderBottom: "2px solid var(--jade-deep)", paddingBottom: "0.5rem" }}>
            27. Troubleshooting
          </h2>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.5rem" }}>Page not found (/not-found)</h3>
          <p style={{ lineHeight: 1.7 }}>Click <strong>Back to dashboard</strong> or <strong>Search for books</strong> to recover.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.5rem" }}>Application error (/error)</h3>
          <p style={{ lineHeight: 1.7 }}>Click <strong>Try again</strong> to re-render. If it persists, use <strong>Back to dashboard</strong> or navigate to <Link href="/about" style={{ color: "var(--jade-deep)" }}>/about</Link> to contact the developer. No error ID is displayed — describe the problem in your message.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.5rem" }}>Login fails repeatedly</h3>
          <p style={{ lineHeight: 1.7 }}>Wait a few minutes — the rate limiter resets. If your account request is still waiting, bring your school ID to the library desk or <a href={`tel:${LIBRARY_PHONE}`} style={{ color: "var(--jade-deep)" }}>call the library desk</a>.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.5rem" }}>Can&apos;t lend — {"\u201cmost books allowed\u201d"}</h3>
          <p style={{ lineHeight: 1.7 }}>Return one of the existing borrowed books first, then lend the new one.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.5rem" }}>Cannot find a book</h3>
          <p style={{ lineHeight: 1.7 }}>Try a partial title or ISBN in the book list search. If the book does not exist, a librarian can add it from <Link href="/books" style={{ color: "var(--jade-deep)" }}>/books</Link>.</p>

          <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "1rem 0 0.5rem" }}>Role or permission issue</h3>
          <p style={{ lineHeight: 1.7 }}>Contact an admin to adjust your account role at <Link href="/staff" style={{ color: "var(--jade-deep)" }}>/staff</Link>. Students cannot reserve books on behalf of others.</p>

          <div style={{ background: "var(--danger-soft)", border: "1px solid var(--danger)", borderRadius: 12, padding: "1rem 1.25rem", marginTop: "1rem" }}>
            <p style={{ fontWeight: 700, margin: "0 0 0.4rem", color: "var(--danger)" }}>Known gaps to be aware of</p>
            <ul style={{ margin: 0, paddingLeft: "1.1rem", lineHeight: 1.75, fontSize: "0.9rem", color: "var(--danger)" }}>
              <li>No pagination on books, members, or borrowed books — full list loads on first request</li>
              <li>Role changes require no confirmation step</li>
            </ul>
          </div>
        </section>

      </main>

      {/* ── Footer ─────────────────────────────────────────────── */}
      <footer style={{ background: "var(--ink)", color: "rgba(255,255,255,0.65)", padding: "2rem 1.5rem", fontSize: "0.85rem" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1.5rem" }}>
          <div>
            <p style={{ fontWeight: 700, color: "#fff", margin: "0 0 0.5rem" }}>TRAC Library</p>
            <p style={{ margin: 0 }}>Tawi-Tawi Regional Agricultural College<br />Bongao, Tawi-Tawi, Philippines</p>
          </div>
          <div>
            <p style={{ fontWeight: 700, color: "#fff", margin: "0 0 0.5rem" }}>Quick links</p>
            <nav style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
              {[["/books", "Book list"], ["/shelf", "3D Bookshelf"], ["/circulation", "Borrow & return"], ["/about", "About & Privacy"], ["/user-guidelines", "User Guidelines"]].map(([href, label]) => (
                <Link key={href} href={href} style={{ color: "rgba(255,255,255,0.65)", textDecoration: "none" }}>{label}</Link>
              ))}
            </nav>
          </div>
          <div>
            <p style={{ fontWeight: 700, color: "#fff", margin: "0 0 0.5rem" }}>Contact</p>
            <p style={{ margin: 0 }}><a href={`tel:${LIBRARY_PHONE}`} style={{ color: "#fff", textDecoration: "underline" }}>Call the library desk</a></p>
          </div>
        </div>
        <div style={{ maxWidth: 1200, margin: "1.5rem auto 0", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "1rem", textAlign: "center" }}>
          <p style={{ margin: "0 0 0.5rem" }}>
            <a href="/about#developers" style={{ color: "#fff", textDecoration: "underline" }}>About TRAC Library and its developers</a>
          </p>
          <p style={{ margin: "1rem 0 0 0" }}>© {new Date().getFullYear()} TRAC Library. Source: <code>docs/USER_GUIDE.md</code> in the project repository.</p>
        </div>
      </footer>
    </div>
  );
}
