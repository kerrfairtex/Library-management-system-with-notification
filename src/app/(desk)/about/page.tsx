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
          <strong>TRAC Library</strong> is the library website of{" "}
          <strong>Tawi-Tawi Regional Agricultural College</strong> in Bongao,
          Tawi-Tawi, Philippines. It helps the library list its books, lend and
          take back books, keep places in line for books, track fines, and send
          reminders. Students can also look at the books on a 3D bookshelf from
          a phone or computer.
        </p>
      </Section>

      <Section title="What you can do">
        <ul>
          <li><strong>Find books</strong>: search by title, author, ISBN or subject, and see how many copies are on the shelf.</li>
          <li><strong>Borrow and return</strong>: librarians lend and take back books at the desk, give more time on a book, and see what is due.</li>
          <li><strong>Reserve</strong>: if every copy is borrowed, reserve the book and get in line for the next copy.</li>
          <li><strong>Fines</strong>: a book returned late adds a small fine for each late day. You can see what you owe.</li>
          <li><strong>Notifications</strong>: reminders when a book is almost due or late, and notices when a book is checked out, returned or given more time.</li>
          <li><strong>Reports</strong>: the most borrowed books, the most active borrowers, and late books.</li>
          <li><strong>3D bookshelf</strong>: drag to look along the shelf, tap a book to see more, and ask to borrow it.</li>
          <li><strong>Accounts</strong>: you ask for an account, and a librarian checks your school ID before it works.</li>
        </ul>
      </Section>

      <Section title="Who can use it">
        <p>
          Only TRAC <strong>students, faculty and teachers</strong> can borrow
          books. People from outside the school can&apos;t have an account. Borrowers
          can search for books, look at the 3D bookshelf, see the books they
          have and their notifications, and ask to borrow books.
        </p>
        <p>
          <strong>Librarians and admins</strong> take care of the books, lend
          and take back books, handle reservations, record fines, and see
          reports. Only an admin can make librarian and admin accounts.
        </p>
      </Section>

      <Section title="Borrowing rules at a glance">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt><strong>Students</strong></dt><dd>Keep a book 14 days, extend up to 2 times, have up to 3 books at once</dd>
          <dt><strong>School staff</strong></dt><dd>Keep a book 30 days, extend up to 3 times, have up to 10 books at once</dd>
          <dt><strong>Late fine</strong></dt><dd>₱1.00 for each late day, for students</dd>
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
          Want to start? <Link href="/books">Search for books</Link>.
        </p>
      </Section>

      {/* ── Privacy Policy ── */}
      <h2 className="display mb-1 mt-8 text-3xl" id="privacy">Privacy policy</h2>
      <p className="text-muted mb-4 text-sm">
        Starts: August 23, 2026 · For the TRAC Library website and its 3D
        bookshelf.
      </p>

      <Section level={3} id="privacy-collect" title="1. What we keep about you">
        <ul>
          <li><strong>Your account</strong>: your name, email, account type (student, faculty, teacher, librarian or admin), ID number and, for students, department, course, year and section.</li>
          <li><strong>Your borrowing</strong>: the books you borrow, return, extend or reserve, the dates, and any fines. The library needs this to work.</li>
          <li><strong>Your contact details</strong>: your phone or email, if you give them, so we can send you notices.</li>
          <li><strong>Computer records</strong>: the website keeps simple records of each visit (internet address, browser and time) to keep the site safe and stop misuse.</li>
        </ul>
        <p>We do <strong>not</strong> ask for bank or card details. You pay fines in person at the library desk.</p>
      </Section>

      <Section level={3} title="2. How we use it">
        <ul>
          <li>To run the library: track borrowed books, check borrowing limits, and work out due dates and fines.</li>
          <li>To tell you about due dates, late books, reserved books that are ready, and changes to your account.</li>
          <li>To check that it is really you when you sign in, and to keep the website safe.</li>
          <li>To count things, like the most borrowed books, so the library can buy better books. Only library staff can see what one person borrowed.</li>
        </ul>
      </Section>

      <Section level={3} title="3. What we do NOT do">
        <ul>
          <li>We do not sell or rent your information to anyone.</li>
          <li>We do not use your information for ads.</li>
          <li>We do not follow you on other websites or apps.</li>
        </ul>
      </Section>

      <Section level={3} title="4. Cookies">
        <p>
          A cookie is a small file the website saves in your browser. We use only
          one cookie, to keep you signed in. It does not hold your name or other
          details, and it ends when you sign out or after some time. We do not use
          cookies for ads. We count visits to the website without cookies, using
          Vercel Analytics.
        </p>
      </Section>

      <Section level={3} title="5. Who can see your information">
        <p>
          Your information stays in the library system. It is saved on Supabase,
          a safe online database, and sent over secure connections. We share it
          only:
        </p>
        <ul>
          <li>With library staff, when they need it for their work;</li>
          <li>When the law says we must;</li>
          <li>With the companies that run the website (Supabase, Vercel and Render), only as much as they need. They must keep it safe.</li>
        </ul>
      </Section>

      <Section level={3} title="6. How long we keep it, and your rights">
        <ul>
          <li>We keep <strong>borrowing records</strong> while your account is active, plus one school year. Then we check if they can be deleted.</li>
          <li>You can ask to <strong>see</strong>, <strong>fix</strong> or <strong>delete</strong> your information at any time. Ask at the library desk. We may need to keep some records if you still have unpaid fines, or for checking the library&apos;s accounts.</li>
        </ul>
      </Section>

      <Section level={3} title="7. Keeping your information safe">
        <p>
          Your password is locked with strong protection. Nobody, not even the
          staff, can read it. The website always uses a secure (HTTPS)
          connection. The public 3D bookshelf shows only how many copies are on
          the shelf, never who borrowed a book.
        </p>
      </Section>

      <Section level={3} title="8. Changes and questions">
        <p>
          If we make a big change to this policy, we will post the new version on
          this page with a new start date. For questions or requests:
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
