import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "About & privacy",
  description:
    "About the TRAC Library Management System and its privacy policy. Tawi-Tawi Regional Agricultural College, Bongao, Tawi-Tawi.",
};

const FB = "https://www.facebook.com/share/1EMjsmK2Cu/";
const TIKTOK = "https://www.tiktok.com/@kerrsmatters?_r=1&_t=ZS-997ZGDLtD9t";
import { LIBRARY_PHONE as PHONE } from "@/lib/site";

function Section({
  id,
  title,
  level = 2,
  children,
}: {
  id?: string;
  title: string;
  /** h2 for top-level sections, h3 inside the privacy policy. */
  level?: 2 | 3;
  children: React.ReactNode;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section id={id} className="panel mb-4 p-4 md:p-5">
      <Heading className="display mb-2 text-xl">{title}</Heading>
      <div className="about-prose">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <div>
      <PageHeader title="About TRAC Library" subtitle="What the library system does, who can use it, and how we handle your data." />

      <Section title="What is TRAC Library?">
        <p>
          <strong>TRAC Library</strong> is the web-based Library Management
          System of the <strong>Tawi-Tawi Regional Agricultural College</strong> in
          Bongao, Tawi-Tawi, Philippines. It digitizes the library&apos;s day-to-day
          work: listing books, lending and returning them, reservations, fines,
          and reminders. It also gives students a modern way to discover and borrow
          books, including an interactive 3D bookshelf they can browse from any
          device.
        </p>
        <p>
          The system follows proven academic-library workflows (modeled on the
          open-source Koha library platform) rebuilt as a modern web
          application: Next.js, TypeScript, Tailwind CSS, Three.js, and
          Supabase PostgreSQL.
        </p>
      </Section>

      <Section title="Features">
        <ul>
          <li><strong>Find books</strong>: search by title, author, ISBN or subject, and see how many copies are on the shelf.</li>
          <li><strong>Borrow and return</strong>: librarians lend and take back books at the desk by scanning them, extend due dates, and track what is due.</li>
          <li><strong>Reservations</strong>: if every copy is borrowed, reserve the book and get in line for the next copy.</li>
          <li><strong>Fines</strong>: books returned late add a fine for each day late. Each borrower can see what they owe.</li>
          <li><strong>Notifications</strong>: reminders when a book is almost due or late, and notices when a book is lent, returned or extended.</li>
          <li><strong>Reports</strong>: the most borrowed books, the most active borrowers, and late books.</li>
          <li><strong>3D Bookshelf</strong> — drag to browse the collection, pull a book forward for details, and borrow directly.</li>
          <li><strong>Member accounts</strong> — students sign in with Google or school credentials; librarians manage the collection.</li>
        </ul>
      </Section>

      <Section title="Who can use it">
        <p>
          Only TRAC <strong>students, faculty and teachers</strong> can borrow
          books. People from outside the school can&apos;t have an account. Borrowers
          can search for books, browse the 3D bookshelf, see the books they
          have and their notifications, and ask to borrow books.
        </p>
        <p>
          <strong>Librarians and administrators</strong> manage the collection,
          lend and take back books, handle reservations, record fines, and run reports.
          Accounts are provisioned by the library administrator.
        </p>
      </Section>

      <Section title="Borrowing rules at a glance">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt><strong>Students</strong></dt><dd>Keep a book 14 days, extend up to 2 times, have up to 3 books at once</dd>
          <dt><strong>School staff</strong></dt><dd>Keep a book 30 days, extend up to 3 times, have up to 10 books at once</dd>
          <dt><strong>Late fine</strong></dt><dd>₱1.00 for each day late, for students</dd>
        </dl>
      </Section>

      <Section title="Contact & developers" id="developers">
        <ul>
          <li>Contact number: <a href={`tel:${PHONE}`}>Call the library desk</a></li>
        </ul>
        <p className="mt-3">
          <strong>Developers</strong>
        </p>
        <ul>
          <li>Aisha W. Daluddin</li>
          <li>Analyn L. Husain</li>
          <li>Lowza A. Abdul</li>
          <li>Dainel M. Al-basri</li>
          <li>Adzlina A. Sahidjuan</li>
        </ul>
        <p className="mt-3">
          Ready to explore? <Link href="/books">Search for books</Link>.
        </p>
      </Section>

      {/* ── Privacy Policy ── */}
      <h2 className="display mb-1 mt-8 text-3xl" id="privacy">Privacy policy</h2>
      <p className="text-muted mb-4 text-sm">
        Effective date: August 23, 2026 · Applies to trac-library web
        application and its 3D bookshelf companion site.
      </p>

      <Section level={3} id="privacy-collect" title="1. Information we collect">
        <ul>
          <li><strong>Account information</strong> — your name, email address, role (student/librarian/admin), and, if you sign in with Google, your Google account identifier and display name.</li>
          <li><strong>Library activity</strong> — which books you borrow, return, extend or reserve; associated dates; and any fines accrued. This is the core record of the library itself.</li>
          <li><strong>Contact preferences</strong> — phone/email if you provide them for notifications.</li>
          <li><strong>Technical data</strong> — standard server logs (IP address, user agent, timestamps) used for security rate-limiting and abuse prevention.</li>
        </ul>
        <p>We do <strong>not</strong> collect payment card data. Fines are settled at the library desk in person.</p>
      </Section>

      <Section level={3} title="2. How we use your information">
        <ul>
          <li>To run the library: keep track of borrowed books, apply the borrowing limits, and work out due dates and fines.</li>
          <li>To notify you about due dates, late books, reserved books that are ready, and account status changes.</li>
          <li>To authenticate you and keep the system secure (session cookies, rate limiting).</li>
          <li>To produce anonymized or aggregate statistics (e.g., most-borrowed titles) that help the library improve its collection. These reports never expose individual reading histories outside authorized library staff.</li>
        </ul>
      </Section>

      <Section level={3} title="3. What we do NOT do">
        <ul>
          <li>We do not sell or rent your personal information to anyone.</li>
          <li>We do not use your data for advertising or build marketing profiles.</li>
          <li>We do not track you across other websites or apps.</li>
        </ul>
      </Section>

      <Section level={3} title="4. Cookies & sessions">
        <p>
          TRAC Library uses a single essential session cookie to keep you signed
          in. It contains no personal data beyond an opaque session token and
          expires when you log out or after the session lifetime. We do not use
          advertising or third-party analytics-tracking cookies. Aggregate,
          cookie-less traffic counting may be performed via Vercel Analytics.
        </p>
      </Section>

      <Section level={3} title="5. Data sharing">
        <p>
          Your data stays within the library system. It is stored on Supabase
          (PostgreSQL cloud hosting) under the Institute&apos;s project, protected
          by row-level security and encrypted connections. Data is shared only:
        </p>
        <ul>
          <li>With authorized library staff performing their duties;</li>
          <li>When required by law or valid legal process;</li>
          <li>With service providers strictly as needed to host the system (Supabase, Vercel/Render), bound by their own security obligations.</li>
        </ul>
      </Section>

      <Section level={3} title="6. Data retention & your rights">
        <ul>
          <li><strong>Borrowing records</strong> are retained for as long as your membership remains active plus one academic year, then reviewed for deletion.</li>
          <li>You may <strong>request access</strong>, <strong>correction</strong>, or <strong>deletion</strong> of your personal information at any time by contacting the library desk or the developer using the contact details below. Deletion of borrowing history may be limited where records are needed for outstanding fines or audit purposes.</li>
          <li>Google sign-in users can revoke the app&apos;s access anytime from their Google Account security settings.</li>
        </ul>
      </Section>

      <Section level={3} title="7. Security">
        <p>
          Passwords are stored as salted scrypt hashes and are never readable by
          staff. All traffic runs over HTTPS. Database access uses scoped keys;
          the public bookshelf feed exposes only anonymous copy counts — never
          who borrowed what.
        </p>
      </Section>

      <Section level={3} title="8. Changes & contact">
        <p>
          If this policy changes materially, the updated version will be posted
          on this page with a new effective date. Questions, data requests, or
          concerns:
        </p>
        <ul>
          <li>Phone: <a href={`tel:${PHONE}`}>Call the library desk</a></li>
        </ul>
      </Section>

      <div className="mb-8">
        <ButtonLink href="/">Back to home</ButtonLink>
      </div>
    </div>
  );
}
