"use client";

/*
 * Circulation desk home for librarians (admins get the same view plus their
 * own panels via `adminPanels`). Data comes from staff-only endpoints that
 * already enforce loans.manage / members.write on the server.
 */
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { useApi } from "@/lib/hooks";
import type { Book, Fine, Member, Notification, PublicUser } from "@/lib/types";
import type { EnrichedLoan } from "@/lib/utils";
import { formatDate, notificationTone } from "@/lib/utils";
import { statusLabel } from "@/lib/status-tone";
import { roleLabel } from "@/lib/permissions";
import {
  deskHoldQueues,
  deskToday,
  finesSummary,
  overdueLoans,
  pendingSignups,
  peso,
  type DeskHoldRow,
} from "@/lib/dashboard-stats";
import { Greeting, KpiRow, Panel, QuickActions } from "./DashboardKit";
import { Badge, buttonClass, Table } from "@/components/ui";

const muted = "text-muted";

export function DeskDashboard({
  user,
  notifications,
  books,
  members,
  adminPanels,
  extraActions = [],
}: {
  user: PublicUser;
  notifications: Notification[];
  books: Book[];
  members: Member[];
  adminPanels?: ReactNode;
  extraActions?: { href: string; label: string }[];
}) {
  const loans = useApi<{ data: EnrichedLoan[]; hasMore: boolean }>("/api/loans?pageSize=1000");
  const holds = useApi<{ holds: DeskHoldRow[] }>("/api/holds");
  const fines = useApi<{ fines: Fine[] }>("/api/fines");
  const accounts = useApi<PublicUser[]>("/api/users");
  const now = useMemo(() => new Date(), []);

  const bookTitle = useMemo(() => new Map(books.map((b) => [b.id, b.title])), [books]);
  const memberName = useMemo(() => new Map(members.map((m) => [m.id, m.name])), [members]);

  const loanRows = loans.data?.data ?? [];
  const today = deskToday(loanRows, now);
  const overdue = overdueLoans(loanRows, now);
  const queues = deskHoldQueues(holds.data?.holds ?? []);
  const money = finesSummary(fines.data?.fines ?? [], now);
  const signups = pendingSignups(accounts.data ?? []);
  const kpiLoading = loans.loading || holds.loading || fines.loading;

  return (
    <div className="space-y-5">
      <Greeting
        name={user.name}
        role={user.role}
        subtitle={
          user.role === "admin"
            ? "Today's desk, plus accounts and system setup."
            : "Today's desk: what went out, what came back, and what needs you."
        }
      />

      <KpiRow
        loading={kpiLoading}
        items={[
          { label: "Lent today", value: today.checkouts, hint: `${today.returns} returned today` },
          {
            label: "Overdue",
            value: overdue.length,
            hint: overdue.length ? "Books past their due date" : "Nothing past due",
            tone: overdue.length ? "danger" : undefined,
            status: "Action needed",
          },
          {
            label: "Awaiting pickup",
            value: queues.pickups.length,
            hint: `${queues.waiting.length} reservations waiting for a copy`,
            tone: queues.pickups.length ? "ok" : undefined,
            status: "Ready",
          },
          {
            label: "Fines outstanding",
            value: peso(money.outstanding),
            hint: `${money.membersOwing} member${money.membersOwing === 1 ? "" : "s"} owe`,
            tone: money.outstanding > 0 ? "warn" : undefined,
            status: "Unpaid",
          },
        ]}
      />

      <section className="grid gap-5 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Overdue"
          href="/loans"
          linkLabel="All borrowed books"
          loading={loans.loading}
          error={loans.error}
          onRetry={loans.reload}
          empty={overdue.length === 0 ? { title: "Nothing overdue", body: "Every borrowed book is still within its due date." } : null}
        >
          <Table compact caption="Overdue books" columns={["Book", "Borrower", "Due", "Late"]}>
            {overdue.slice(0, 8).map((l) => (
              <tr key={l.id}>
                <td className="max-w-[16rem] truncate font-semibold" title={l.book?.title}>{l.book?.title ?? "Unknown book"}</td>
                <td className="max-w-[12rem] truncate">{l.member?.name ?? "Unknown borrower"}</td>
                <td className="whitespace-nowrap">{formatDate(l.dueAt)}</td>
                <td>
                  <Badge tone="danger">
                    {l.daysOverdue} day{l.daysOverdue === 1 ? "" : "s"}
                  </Badge>
                </td>
              </tr>
            ))}
          </Table>
          {overdue.length > 8 && (
            <p className={`mt-2 text-xs ${muted}`}>Showing the 8 most overdue of {overdue.length}.</p>
          )}
          {loans.data?.hasMore && (
            <p className={`mt-1 text-xs ${muted}`}>Counts cover the latest 1,000 borrowed books.</p>
          )}
        </Panel>

        <Panel
          title="Reservations"
          href="/holds"
          linkLabel="Reservation list"
          loading={holds.loading}
          error={holds.error}
          onRetry={holds.reload}
          empty={
            queues.pickups.length + queues.waiting.length === 0
              ? { title: "No reservations", body: "Nothing to shelve for pickup." }
              : null
          }
        >
          {queues.pickups.length > 0 && (
            <>
              <p className="label">Ready for pickup</p>
              <ul className="mb-3 space-y-2">
                {queues.pickups.slice(0, 4).map((h) => (
                  <li key={h.id} className="rounded-xl border border-[var(--line)] px-3 py-2">
                    <p className="truncate font-semibold">{bookTitle.get(h.book_id) ?? "Unknown book"}</p>
                    <p className={`text-xs ${muted}`}>
                      {memberName.get(h.member_id) ?? "Unknown borrower"}
                      {h.expires_at ? ` · pick up by ${formatDate(h.expires_at)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
          {queues.waiting.length > 0 && (
            <>
              <p className="label">Waiting for a copy</p>
              <ul className="space-y-2">
                {queues.waiting.slice(0, 4).map((h) => (
                  <li key={h.id} className="rounded-xl border border-[var(--line)] px-3 py-2">
                    <p className="truncate font-semibold">{bookTitle.get(h.book_id) ?? "Unknown book"}</p>
                    <p className={`text-xs ${muted}`}>
                      {memberName.get(h.member_id) ?? "Unknown borrower"} · since {formatDate(h.placed_at)}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
          {queues.borrowRequests > 0 && (
            <Link href="/holds" className={buttonClass("ghost", "mt-3 w-full")}>
              Review {queues.borrowRequests} borrow request{queues.borrowRequests === 1 ? "" : "s"}
            </Link>
          )}
        </Panel>
      </section>

      <section className="grid gap-5 lg:grid-cols-3">
        <Panel
          title="Account requests"
          href="/staff"
          linkLabel={user.role === "admin" ? "User accounts" : "Borrower accounts"}
          loading={accounts.loading}
          error={accounts.error}
          onRetry={accounts.reload}
          empty={signups.length === 0 ? { title: "No account requests", body: "Requests from the Request an account page appear here. Check the school ID before approving." } : null}
        >
          <ul className="space-y-2">
            {signups.slice(0, 5).map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{u.name}</p>
                  <p className={`truncate text-xs ${muted}`}>{u.email}</p>
                </div>
                <Badge tone="warn" className="shrink-0">{roleLabel(u.role)}</Badge>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Fines" href="/fines" linkLabel="Fines desk" loading={fines.loading} error={fines.error} onRetry={fines.reload}>
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className={`text-xs ${muted}`}>Outstanding</dt>
              <dd className="stat-value text-2xl">{peso(money.outstanding)}</dd>
            </div>
            <div>
              <dt className={`text-xs ${muted}`}>Collected today</dt>
              <dd className="stat-value text-2xl">{peso(money.paidToday)}</dd>
            </div>
            <div className="col-span-2">
              <dt className={`text-xs ${muted}`}>Members with unpaid fines</dt>
              <dd className="font-semibold">{money.membersOwing}</dd>
            </div>
          </dl>
        </Panel>

        <Panel
          title="Notifications"
          href="/notifications"
          linkLabel="All notifications"
          empty={notifications.length === 0 ? { title: "No notifications", body: "Low stock and overdue notices will appear here." } : null}
        >
          <ul className="space-y-2">
            {notifications.slice(0, 4).map((n) => (
              <li key={n.id} className={`rounded-xl border border-[var(--line)] px-3 py-2 ${n.read ? "opacity-70" : ""}`}>
                <span className={`badge ${notificationTone(n.type)}`}>{statusLabel(n.type)}</span>
                <p className="mt-1 text-sm font-semibold">{n.title}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </section>

      {adminPanels}

      <QuickActions
        actions={[
          { href: "/circulation/checkout", label: "Lend a book", primary: true },
          { href: "/circulation/checkin", label: "Return" },
          { href: "/members", label: "Find or add a borrower" },
          ...extraActions,
        ]}
      />
    </div>
  );
}
