import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { LIBRARY_PHONE } from "@/lib/site";

export const metadata: Metadata = {
  title: "User guidelines",
  description:
    "How to use TRAC Library: get an account, find and borrow books, reserve books, see your fines, and run the library desk.",
};

/*
 * Public help page in simple English. Many readers use English as a second
 * language, so keep sentences short and use everyday words.
 * Longer version: docs/USER_GUIDE.md
 */

const SECTIONS: [id: string, label: string][] = [
  ["start", "Get started"],
  ["borrowers", "For borrowers"],
  ["librarians", "For librarians"],
  ["admins", "For admins"],
  ["words", "Words you will see"],
  ["help", "Problems and help"],
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="display mb-3 border-b-2 border-[var(--jade-deep)] pb-2 text-2xl md:text-3xl">
        {title}
      </h2>
      <div className="grid gap-4">{children}</div>
    </section>
  );
}

function Topic({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="panel p-4 md:p-5">
      <h3 className="display mb-2 text-xl">{title}</h3>
      <div className="about-prose">{children}</div>
    </div>
  );
}

const WORDS: [word: string, meaning: string][] = [
  ["Available", "The book is on the shelf. You can borrow it."],
  ["Borrowed", "Someone has the book now."],
  ["Overdue", "The due date has passed. Please return the book."],
  ["Returned", "The book is back in the library."],
  ["Extend", "Keep a book longer. This gives you a new due date."],
  ["Borrow request", "You asked to borrow a book. A librarian must say yes first."],
  ["Reservation", "Your place in line for a book that someone else has now."],
  ["Waiting", "You are in line. The book is not ready yet."],
  ["Ready for pickup", "The library is keeping a copy for you. Get it at the desk before the date shown."],
  ["Paused", "You stopped your reservation for a while. You keep your place in line."],
  ["Pending", "Waiting for a librarian to check or approve it."],
  ["Unpaid", "You still need to pay this fine."],
  ["Part paid", "You paid some of the fine. The rest is still unpaid."],
  ["Paid", "The fine is fully paid."],
  ["Removed (fine)", "The library removed the fine. You do not need to pay it."],
  ["Library use only", "You can read this book in the library, but you cannot take it home."],
  ["Damaged / Lost", "This copy cannot be borrowed."],
  ["No longer used", "This copy was taken out of the library for good."],
];

export default function UserGuidelinesPage() {
  return (
    <div className="min-h-screen bg-[var(--mist)] text-[var(--ink)]">
      <PublicHeader
        links={[
          { href: "/catalog", label: "Books" },
          { href: "/shelf", label: "3D bookshelf" },
          { href: "/about", label: "About & privacy" },
        ]}
      />

      <div className="bg-[var(--jade-deep)] px-4 pb-10 pt-12 text-white">
        <div className="mx-auto max-w-4xl">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest opacity-80">TRAC Library</p>
          <h1 className="display mb-3 text-3xl md:text-5xl">User guidelines</h1>
          <p className="mb-5 max-w-[56ch] text-base opacity-90 md:text-lg">
            How to use the library website. Simple steps for students, faculty, librarians and admins of
            Tawi-Tawi Regional Agricultural College.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="btn bg-white font-bold text-[var(--jade-deep)]">
              Sign in
            </Link>
            <Link href="/catalog" className="btn bg-white/20 font-bold text-white">
              Find books
            </Link>
          </div>
        </div>
      </div>

      <nav aria-label="On this page" className="border-b border-[var(--line)] bg-white px-4 py-3">
        <ul className="mx-auto flex max-w-4xl flex-wrap gap-x-5 gap-y-2 text-sm">
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="link font-semibold">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <main id="main" className="mx-auto grid max-w-4xl gap-10 px-4 pb-16 pt-8">
        <Section id="start" title="Get started">
          <Topic title="What is TRAC Library?">
            <p>
              TRAC Library is the library website of Tawi-Tawi Regional Agricultural College in Bongao, Tawi-Tawi.
              You can use it on a phone or a computer.
            </p>
            <ul>
              <li>Anyone can search for books and see if a copy is on the shelf. No account is needed.</li>
              <li>To borrow or reserve a book, you need an account.</li>
              <li>Only TRAC students and faculty can get an account.</li>
            </ul>
          </Topic>

          <Topic title="Get an account">
            <ul>
              <li>
                Open the <Link href="/request-account">Request an account</Link> page.
              </li>
              <li>Fill in your name, email, ID number and school details. Choose a password.</li>
              <li>Bring your school ID to the library desk.</li>
              <li>A librarian checks your ID and turns on your account. Then you can sign in.</li>
            </ul>
            <p>Librarian and admin accounts are made by an admin. Do not share your account with anyone.</p>
          </Topic>

          <Topic title="Sign in and sign out">
            <ul>
              <li>
                Go to the <Link href="/login">Sign in</Link> page. Type your email and password, then press{" "}
                <strong>Sign in</strong>.
              </li>
              <li>
                Students and faculty start on the <strong>3D bookshelf</strong>. To see your borrowed books and fines,
                press your name at the top, then <strong>My library</strong>. Staff start on the desk home page.
              </li>
              <li>
                To sign out, open the account menu at the top right and choose <strong>Sign out</strong>.
              </li>
              <li>
                Forgot your password? <a href={`tel:${LIBRARY_PHONE}`}>Call the library desk</a>. A librarian will give
                you a new password.
              </li>
            </ul>
          </Topic>

          <Topic title="Using the menu">
            <p>
              After you sign in, the menu is on the left side. On a phone, press <strong>Menu</strong> at the top to
              open it. The bell at the top shows your new notifications.
            </p>
          </Topic>
        </Section>

        <Section id="borrowers" title="For borrowers (students and faculty)">
          <Topic title="Find a book">
            <ul>
              <li>
                Choose <strong>Find books</strong> in the menu. Type a title, author or ISBN.
              </li>
              <li>The list shows how many copies are on the shelf and where to find them.</li>
              <li>
                You can also look at the books on the <Link href="/shelf">3D bookshelf</Link>. Drag to move along the
                shelf. Tap a book to see more about it.
              </li>
            </ul>
          </Topic>

          <Topic title="Borrow a book">
            <ul>
              <li>
                If a copy is on the shelf, press <strong>Request to borrow</strong>.
              </li>
              <li>A librarian checks your request and keeps a copy for you.</li>
              <li>You get a notification when the book is ready. Get it at the library desk.</li>
              <li>You can also go to the desk and ask the librarian to lend you a book.</li>
            </ul>
          </Topic>

          <Topic title="Reserve a book">
            <ul>
              <li>
                If every copy is borrowed, press <strong>Reserve this book</strong>. You get a place in line.
              </li>
              <li>When a copy comes back, the library keeps it for you and sends you a notification.</li>
              <li>Get the book before the pickup date, or it goes to the next person in line.</li>
              <li>
                Going away for a while? <strong>Pause</strong> your reservation. You keep your place in line. Press{" "}
                <strong>Resume</strong> when you are back.
              </li>
            </ul>
          </Topic>

          <Topic title="My borrowed books">
            <ul>
              <li>This page shows the books you have now and their due dates.</li>
              <li>It also shows your reservations, your borrow requests and the books you returned.</li>
              <li>
                Need more time? Press <strong>Extend</strong> to get a new due date. You can only extend a few times.
                You cannot extend a book if someone else reserved it.
              </li>
            </ul>
          </Topic>

          <Topic title="Fines">
            <ul>
              <li>If you return a book late, you pay a small fine for each day it is late.</li>
              <li>
                <strong>My fines</strong> shows how much you owe.
              </li>
              <li>Pay your fine at the library desk. You cannot pay online.</li>
              <li>
                The fine for each day, and how long you can keep a book, are on the{" "}
                <Link href="/about">About</Link> page.
              </li>
            </ul>
          </Topic>

          <Topic title="Notifications">
            <ul>
              <li>The library tells you when a book is almost due, when it is late, and when a reserved book is ready.</li>
              <li>
                Press <strong>Mark read</strong> on one notice, or <strong>Mark all read</strong> for all of them.
              </li>
              <li>
                Press <strong>Email settings</strong> to choose which notices are also sent to your email.
              </li>
            </ul>
          </Topic>

          <Topic title="My profile">
            <p>
              See your account details. You can change your name and your password here. To fix your ID number or school
              details, ask at the library desk.
            </p>
          </Topic>
        </Section>

        <Section id="librarians" title="For librarians">
          <Topic title="Home page">
            <p>
              Your home page shows today&apos;s work: books checked out and returned today, late books, books waiting for pickup,
              unpaid fines, and new account requests. The buttons at the top open the most used pages.
            </p>
          </Topic>

          <Topic title="Check out">
            <ol className="ml-5 list-decimal">
              <li>
                Go to <strong>Borrow &amp; return</strong>, then <strong>Check out</strong>.
              </li>
              <li>Scan the borrower&apos;s card or ID, or type their name. Press <strong>Select</strong>.</li>
              <li>Scan the book, or type the title. Press <strong>Check out</strong>.</li>
              <li>The page shows the due date. The borrower gets a notice.</li>
            </ol>
            <p>
              If the borrower already has the most books allowed, the page tells you. They must return a book first.
            </p>
          </Topic>

          <Topic title="Check in">
            <ol className="ml-5 list-decimal">
              <li>
                Go to <strong>Borrow &amp; return</strong>, then <strong>Check in</strong>.
              </li>
              <li>Scan the barcode, or type the title, and press Enter.</li>
              <li>The book shows in the list as returned. If it was late, a fine is added for you.</li>
            </ol>
          </Topic>

          <Topic title="Borrowed books">
            <p>
              See every book that is out. Filter by <strong>Overdue</strong> to see late books. From here you can extend
              a due date or mark a book as returned.
            </p>
          </Topic>

          <Topic title="Reservations and requests">
            <ul>
              <li>Books ready for pickup are at the top. Then borrow requests. Then people waiting in line.</li>
              <li>
                <strong>Approve</strong> a borrow request to keep a copy for the borrower. <strong>Reject</strong> it
                if you cannot lend the book. Write a short reason so they understand.
              </li>
              <li>
                <strong>Set aside a copy</strong> for the next person in line. They get a notice to pick it up.
              </li>
              <li>
                When they come, press <strong>Check out</strong>.
              </li>
            </ul>
          </Topic>

          <Topic title="Fines">
            <ul>
              <li>
                <strong>Take payment</strong>: type how much the borrower paid. If they pay only part, the rest stays
                unpaid.
              </li>
              <li>
                <strong>Remove fine</strong>: the borrower does not need to pay it any more. Write the reason.
              </li>
            </ul>
          </Topic>

          <Topic title="Book list">
            <ul>
              <li>
                Press <strong>Add book</strong> to add a new title. Fill in the title, author, category, shelf and
                number of copies.
              </li>
              <li>
                Press <strong>Add picture</strong> to add a photo of the front cover. You can take the photo with your
                phone. Books with no picture show the cover from the ISBN, if one is found.
              </li>
              <li>Open a book to see each copy and its barcode. You can mark a copy as damaged, lost or library use only.</li>
            </ul>
          </Topic>

          <Topic title="Borrowers">
            <ul>
              <li>
                Everyone who borrows books is on the <strong>Borrowers</strong> page. Find a borrower, change their
                details, or turn them off and on.
              </li>
              <li>
                <strong>Add borrower</strong>: fill in their details. Tick <strong>Can sign in to the website</strong> and
                give a password if they should use the website. Leave it unticked for desk-only borrowers.
              </li>
              <li>
                <strong>Account requests</strong> are at the top of the page. Check the person&apos;s school ID at the
                desk first. Then press <strong>Approve</strong>.
              </li>
            </ul>
          </Topic>

          <Topic title="Reports">
            <p>
              See how many books the library has, how many are out and late, the most borrowed books, the most active
              borrowers, and fines paid. Choose a time period at the top.
            </p>
          </Topic>
        </Section>

        <Section id="admins" title="For admins">
          <Topic title="What admins can do">
            <p>Admins can do everything a librarian can do. They can also:</p>
            <ul>
              <li>
                <strong>Staff accounts</strong>: add, change or remove librarian and admin accounts.
              </li>
              <li>
                <strong>Account summary</strong>: see how many accounts there are, and which student records are missing
                details.
              </li>
              <li>
                <strong>System settings</strong>: set the borrowing rules for each account type: how many days, how many
                books, how many times to extend, and the fine for each late day.
              </li>
              <li>
                <strong>Academic setup</strong>: add departments and courses.
              </li>
            </ul>
            <p>You cannot remove your own admin account. The library must always have at least one admin.</p>
          </Topic>
        </Section>

        <Section id="words" title="Words you will see">
          <div className="panel overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Words used on the library website and what they mean</caption>
              <thead>
                <tr className="border-b border-[var(--line)]">
                  <th scope="col" className="px-4 py-3">
                    Word
                  </th>
                  <th scope="col" className="px-4 py-3">
                    What it means
                  </th>
                </tr>
              </thead>
              <tbody>
                {WORDS.map(([word, meaning]) => (
                  <tr key={word} className="border-b border-[var(--line)] last:border-0">
                    <th scope="row" className="whitespace-nowrap px-4 py-3 font-semibold">
                      {word}
                    </th>
                    <td className="px-4 py-3">{meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="help" title="Problems and help">
          <Topic title="I cannot sign in">
            <ul>
              <li>Check your email and password. Make sure Caps Lock is off.</li>
              <li>If you just sent a request, bring your school ID to the library desk first.</li>
              <li>If you tried many times, wait a few minutes and try again.</li>
              <li>
                Still not working? <a href={`tel:${LIBRARY_PHONE}`}>Call the library desk</a>.
              </li>
            </ul>
          </Topic>
          <Topic title="I cannot find a book">
            <p>Type only part of the title, or check the spelling. If the library does not have it, ask a librarian.</p>
          </Topic>
          <Topic title="I cannot borrow more books">
            <p>You have the most books allowed. Return a book first, then borrow a new one.</p>
          </Topic>
          <Topic title="I cannot extend a book">
            <p>
              You used all your extensions, someone reserved the book, or you have unpaid fines. Return the book by the
              due date, or ask at the library desk.
            </p>
          </Topic>
          <Topic title="A page shows an error">
            <p>
              Press <strong>Try again</strong>. If it still does not work, go back to your home page and{" "}
              <a href={`tel:${LIBRARY_PHONE}`}>call the library desk</a>.
            </p>
          </Topic>
        </Section>
      </main>

      <footer className="bg-[var(--ink)] px-4 py-8 text-sm text-white/70">
        <div className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-3">
          <div>
            <p className="mb-2 font-bold text-white">TRAC Library</p>
            <p>
              Tawi-Tawi Regional Agricultural College
              <br />
              Bongao, Tawi-Tawi, Philippines
            </p>
          </div>
          <nav aria-label="Quick links">
            <p className="mb-2 font-bold text-white">Quick links</p>
            <ul className="grid gap-1">
              {[
                ["/catalog", "Find books"],
                ["/shelf", "3D bookshelf"],
                ["/about", "About & privacy"],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="text-white/70 hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <p className="mb-2 font-bold text-white">Contact</p>
            <a href={`tel:${LIBRARY_PHONE}`} className="text-white underline">
              Call the library desk
            </a>
          </div>
        </div>
        <p className="mx-auto mt-6 max-w-4xl border-t border-white/10 pt-4 text-center">
          © {new Date().getFullYear()} TRAC Library ·{" "}
          <Link href="/about#developers" className="text-white underline">
            About the developers
          </Link>
        </p>
      </footer>
    </div>
  );
}
