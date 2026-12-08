"use client";

/*
 * Home for students and faculty. Every figure
 * comes from the caller's OWN record: /api/my-loans and /api/dashboard both
 * resolve the member from the session, never from the request.
 */
import Link from "next/link";
import { useMemo } from "react";
import { useApi } from "@/lib/hooks";
import type { Notification, PublicUser } from "@/lib/types";
import { formatDate, notificationTone } from "@/lib/utils";
import { statusLabel } from "@/lib/status-tone";
import {
  currentlyBorrowed,
  dueLabel,
  finesOwed,
  holdCounts,
  loanLimitRemaining,
  peso,
  recentActivity,
  type MyFineRow,
  type MyHoldRow,
  type MyLoanRow,
} from "@/lib/dashboard-stats";
import { AcademicShelvesSection } from "@/components/AcademicShelves";
import { Notice } from "@/components/ui";
import { noticeLink } from "@/lib/notices";
import { DueStamp, Greeting, KpiRow, Panel } from "./DashboardKit";

type MyHold = MyHoldRow & { position?: number | null; suspended_at?: string | null };
type MyRequest = { id: string; status: string; placedAt: string; expiresAt: string | null; bookTitle: string };

type MyRecord = {
  loans: MyLoanRow[];
  holds: MyHold[];
  borrowRequests?: MyRequest[];
  fines: MyFineRow[];
  loanLimit: number | null;
  /** False when the borrower record is turned off: they can't borrow. */
  active?: boolean;
};

/** Borrow requests still open: waiting for a librarian, or ready at the desk. */
const OPEN_REQUEST = ["pending", "ready", "approved"];

const muted = "text-muted";

export function PatronDashboard({
  user,
  notifications,
}: {
  user: PublicUser;
  notifications: Notification[];
}) {
  const record = useApi<MyRecord>("/api/my-loans");
  const now = useMemo(() => new Date(), []);

  const loans = record.data?.loans ?? [];
  const holds = record.data?.holds ?? [];
  const requests = (record.data?.borrowRequests ?? []).filter((r) => OPEN_REQUEST.includes(r.status));
  const requestsReady = requests.filter((r) => r.status !== "pending").length;
  const turnedOff = record.data?.active === false;
  const borrowed = currentlyBorrowed(loans, now);
  const overdueCount = borrowed.filter((b) => b.overdue).length;
  const owed = finesOwed(record.data?.fines ?? []);
  const remaining = turnedOff ? 0 : loanLimitRemaining(record.data?.loanLimit, borrowed.length);
  const holdsNow = holdCounts(holds);
  const activity = recentActivity(loans, holds);
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-5">
      <Greeting
        name={user.name}
        role={user.role}
        subtitle="Your borrowed books, reservations and fines at a glance."
      />

      {turnedOff && (
        <Notice tone="warn">
          Your library account is turned off. You can see your books and fines, but you can&apos;t borrow or reserve
          books. Please ask at the library desk.
        </Notice>
      )}

      {/* One search, the same book list as "Find books" in the menu. */}
      <form action="/books" method="get" role="search" className="panel flex flex-col gap-2 p-3 sm:flex-row md:p-4">
        <label htmlFor="dash-q" className="sr-only">Find a book</label>
        <input id="dash-q" name="q" type="search" className="field" placeholder="Find a book by title, author or ISBN" />
        <button type="submit" className="btn btn-primary shrink-0">Find books</button>
      </form>

      <KpiRow
        loading={record.loading}
        items={[
          {
            label: "Borrowed",
            value: borrowed.length,
            hint: overdueCount ? `${overdueCount} overdue` : "None overdue",
            tone: overdueCount ? "danger" : undefined,
            status: "Overdue",
          },
          {
            label: "Can borrow",
            value: remaining,
            hint: turnedOff ? "Account turned off" : `more book${remaining === 1 ? "" : "s"} right now`,
            tone: remaining === 0 ? "warn" : undefined,
            status: "Limit reached",
          },
          {
            // Reserved books and approved borrow requests waiting at the desk.
            label: "Ready to pick up",
            value: holdsNow.ready + requestsReady,
            hint: "At the library desk",
            tone: holdsNow.ready + requestsReady ? "ok" : undefined,
            status: "Get it at the desk",
          },
          {
            label: "Fines owed",
            value: peso(owed),
            hint: owed > 0 ? "Pay at the library desk" : "You're all clear",
            tone: owed > 0 ? "warn" : undefined,
            status: "Unpaid",
          },
        ]}
      />

      <section className="grid gap-5 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Books you have"
          href="/my-loans"
          linkLabel="My borrowed books"
          loading={record.loading}
          error={record.error}
          onRetry={record.reload}
          empty={
            borrowed.length === 0
              ? {
                  title: "You have no borrowed books",
                  body: "Find a book you like and ask to borrow it.",
                  action: <Link href="/books" className="btn btn-primary">Find books</Link>,
                }
              : null
          }
        >
          <ul className="space-y-2">
            {borrowed.map((b) => {
              const tone = b.overdue ? "danger" : b.daysLeft <= 3 ? "warn" : "ok";
              return (
                <li
                  key={b.id}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                    b.overdue ? "border-[var(--danger)] bg-[var(--danger-soft)]" : "border-[var(--line)]"
                  }`}
                >
                  <DueStamp dueAt={b.dueAt} tone={tone} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{b.title}</p>
                    {b.author && <p className={`truncate text-sm ${muted}`}>{b.author}</p>}
                  </div>
                  <span className={`badge tone-${tone === "ok" ? "info" : tone} shrink-0`}>
                    {dueLabel(b.daysLeft, b.overdue)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel
          title="Requests & reservations"
          // Reservations come first on My borrowed books, borrow requests just below.
          href="/my-loans#holds"
          linkLabel="See all"
          loading={record.loading}
          error={record.error}
          onRetry={record.reload}
          empty={
            requests.length === 0 && holds.length === 0
              ? { title: "Nothing waiting", body: "Ask to borrow a book on the shelf, or reserve one someone else has. We'll tell you when it's ready." }
              : null
          }
        >
          <ul className="space-y-2">
            {requests.map((r) => {
              const ready = r.status !== "pending";
              return (
                <li key={`r-${r.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.bookTitle}</p>
                    <p className={`text-xs ${muted}`}>
                      {ready && r.expiresAt ? `Pick up by ${formatDate(r.expiresAt)}` : `Asked ${formatDate(r.placedAt)}`}
                    </p>
                  </div>
                  <span className={`badge ${ready ? "tone-ok" : "tone-warn"} shrink-0`}>
                    {ready ? "Ready for pickup" : "Waiting for approval"}
                  </span>
                </li>
              );
            })}
            {holds.map((h) => {
              const paused = Boolean(h.suspended_at);
              const ready = h.status === "ready";
              return (
                <li key={`h-${h.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{h.books?.title ?? "Unknown title"}</p>
                    <p className={`text-xs ${muted}`}>Reserved {formatDate(h.placed_at)}</p>
                  </div>
                  <span className={`badge ${ready ? "tone-ok" : paused ? "tone-neutral" : "tone-info"} shrink-0`}>
                    {ready ? "Ready for pickup" : paused ? "Paused" : h.position ? `#${h.position} in line` : "Waiting"}
                  </span>
                </li>
              );
            })}
          </ul>
        </Panel>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <Panel
          title={unread ? `Notifications (${unread} new)` : "Notifications"}
          href="/notifications"
          linkLabel="All notifications"
          empty={notifications.length === 0 ? { title: "No notifications", body: "Due date reminders and reservation updates will appear here." } : null}
        >
          <ul className="space-y-2">
            {notifications.slice(0, 5).map((n) => (
              <li key={n.id}>
                {/* Each notice opens the page where you act on it. */}
                <Link
                  href={noticeLink(n.type, "member")?.href ?? "/notifications"}
                  className={`block rounded-xl border border-[var(--line)] px-3 py-2.5 hover:bg-[var(--mist)] ${n.read ? "opacity-70" : ""}`}
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className={`badge ${notificationTone(n.type)}`}>{statusLabel(n.type)}</span>
                    <span className="text-xs text-muted">{formatDate(n.createdAt)}</span>
                  </div>
                  <p className="font-semibold">{n.title}</p>
                  <p className={`text-sm ${muted}`}>{n.message}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title="Recent activity"
          loading={record.loading}
          error={record.error}
          onRetry={record.reload}
          empty={activity.length === 0 ? { title: "Nothing yet", body: "Books you borrow, return and reserve will show up here." } : null}
        >
          <ol className="space-y-2">
            {activity.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-3 border-b border-[var(--line)] pb-2 last:border-0">
                <p className="min-w-0 text-sm">
                  <span className={muted}>{a.verb} </span>
                  <span className="font-semibold">{a.title}</span>
                </p>
                <time className={`shrink-0 text-xs ${muted}`} dateTime={a.at}>{formatDate(a.at)}</time>
              </li>
            ))}
          </ol>
        </Panel>
      </section>

      <AcademicShelvesSection />

    </div>
  );
}
