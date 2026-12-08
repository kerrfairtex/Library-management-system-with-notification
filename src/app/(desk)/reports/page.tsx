"use client";

/*
 * Reports: what the library has right now, and borrowing and fines for a
 * chosen period (last 30 days, this month, this year, all time), with a
 * CSV download of the borrowed books in that period.
 */

import { useMemo, useState, useSyncExternalStore } from "react";
import { useApi } from "@/lib/hooks";
import { useDeskSession } from "@/components/DeskSessionProvider";
import type { Book, Fine, Member, MemberType } from "@/lib/types";
import type { EnrichedLoan } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { statusLabel } from "@/lib/status-tone";
import {
  PERIODS,
  borrowedPerMonth,
  finesForPeriod,
  inPeriod,
  periodStart,
  toCsv,
  topCounts,
  type ReportPeriod,
} from "@/lib/report-stats";
import { Button, Card, EmptyState, ErrorState, InlineBar, KpiRow, PageHeader, RankedBars, Table } from "@/components/ui";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<MemberType, string> = {
  student: "Students",
  faculty: "Faculty",
  teacher: "Faculty",
  staff: "Staff",
};

/** One borrower's type, for a row of the download. */
const ONE_TYPE_LABEL: Record<MemberType, string> = {
  student: "Student",
  faculty: "Faculty",
  teacher: "Faculty",
  staff: "Staff",
};

/**
 * The page's clock: set once when the page subscribes (each time it opens),
 * then read back unchanged, as useSyncExternalStore requires.
 */
let clockMs = 0;
function subscribeClock(onChange: () => void) {
  clockMs = Date.now();
  onChange();
  return () => undefined;
}
function readClock() {
  // First read before subscribing: take the time once, then keep it.
  if (!clockMs) clockMs = Date.now();
  return clockMs;
}

function peso(n: number) {
  return `₱${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const count = (n: number) => n.toLocaleString("en-US");

export default function ReportsPage() {
  const { session: me } = useDeskSession();
  const canManage = me?.user ? canAccess(me.user, "loans.manage") : false;
  const booksApi = useApi<{ books: Book[] }>(canManage ? "/api/books" : null);
  // GET /api/members returns a plain array.
  const membersApi = useApi<Member[]>(canManage ? "/api/members" : null);
  const loansApi = useApi<{ data: EnrichedLoan[]; total: number; hasMore: boolean }>(
    canManage ? "/api/loans?pageSize=1000" : null
  );
  const finesApi = useApi<{ fines: Fine[] }>(canManage ? "/api/fines" : null);
  const [period, setPeriod] = useState<ReportPeriod>("30d");

  // One timestamp for all figures, read when the page opens. getSnapshot must
  // return the SAME value until the store changes: returning Date.now() each
  // call made React re-render without end ("getSnapshot should be cached").
  const nowMs = useSyncExternalStore(subscribeClock, readClock, () => 0);

  const books = useMemo(() => booksApi.data?.books ?? [], [booksApi.data]);
  const loans = useMemo(() => loansApi.data?.data ?? [], [loansApi.data]);
  const members = useMemo(() => (Array.isArray(membersApi.data) ? membersApi.data : []), [membersApi.data]);
  const fines = useMemo(() => finesApi.data?.fines ?? [], [finesApi.data]);
  const loading = booksApi.loading || membersApi.loading || loansApi.loading || finesApi.loading;
  const error = booksApi.error || membersApi.error || loansApi.error || finesApi.error;
  const retry = () => {
    void booksApi.reload();
    void membersApi.reload();
    void loansApi.reload();
    void finesApi.reload();
  };

  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const start = useMemo(() => periodStart(period, now), [period, now]);
  const periodLabel = PERIODS.find(([key]) => key === period)?.[1] ?? "";

  const figures = useMemo(() => {
    const totalCopies = books.reduce((s, b) => s + b.totalCopies, 0);
    const onShelf = books.reduce((s, b) => s + b.availableCopies, 0);
    const out = loans.filter((l) => l.status !== "returned" && !l.returnedAt);
    const overdue = out.filter((l) => l.status === "overdue" || new Date(l.dueAt).getTime() < nowMs);
    const borrowed = loans.filter((l) => inPeriod(l.borrowedAt, start));
    const returned = loans.filter((l) => inPeriod(l.returnedAt, start));
    const byType = new Map<MemberType, number>();
    for (const l of borrowed) {
      // Teacher is retired: count any old teacher loans as Faculty.
      const t = l.member?.memberType === "teacher" ? "faculty" : l.member?.memberType;
      if (t) byType.set(t, (byType.get(t) ?? 0) + 1);
    }
    return {
      totalCopies,
      onShelf,
      out: out.length,
      overdue: overdue.length,
      activeMembers: members.filter((m) => m.active).length,
      borrowed,
      returned: returned.length,
      borrowers: new Set(borrowed.map((l) => l.memberId)).size,
      byType: [...byType.entries()].map(([key, value]) => ({ key, label: TYPE_LABEL[key] ?? key, value })),
      topBooks: topCounts(borrowed, (l) => l.bookId),
      topBorrowers: topCounts(borrowed, (l) => l.memberId),
      perMonth: borrowedPerMonth(loans, now),
      money: finesForPeriod(fines, start),
    };
  }, [books, loans, members, fines, start, now, nowMs]);

  const maxMonth = Math.max(0, ...figures.perMonth.map((m) => m.value));

  function downloadCsv() {
    const csv = toCsv(
      ["Book", "Author", "Borrower", "ID number", "Account type", "Borrowed", "Due", "Returned", "Status"],
      figures.borrowed.map((l) => [
        l.book?.title ?? "Unknown title",
        l.book?.author ?? "",
        l.member?.name ?? "Unknown borrower",
        l.member?.studentId ?? "",
        l.member?.memberType ? ONE_TYPE_LABEL[l.member.memberType] ?? l.member.memberType : "",
        l.borrowedAt.slice(0, 10),
        l.dueAt.slice(0, 10),
        l.returnedAt ? l.returnedAt.slice(0, 10) : "",
        statusLabel(l.status),
      ])
    );
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `borrowed-books-${period}-${now.toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  if (!canManage) {
    return (
      <div>
        <PageHeader title="Reports" />
        <Card>
          <EmptyState title="Librarians and admins only" body="This page is only available to library staff." />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        subtitle="What the library has now, and borrowing and fines for the time you choose."
        action={
          <Button onClick={downloadCsv} disabled={loading || figures.borrowed.length === 0}>
            Download list (CSV)
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={retry} />}

      <section aria-labelledby="now-h" className="space-y-3">
        <h2 id="now-h" className="text-muted text-sm font-semibold">Right now</h2>
        <KpiRow
          loading={loading}
          items={[
            { label: "Books", value: count(books.length), hint: `${count(figures.totalCopies)} copies · ${count(figures.onShelf)} on the shelf` },
            { label: "Checked out now", value: count(figures.out) },
            {
              label: "Overdue",
              value: count(figures.overdue),
              tone: figures.overdue ? "danger" : undefined,
              status: figures.overdue ? "Action needed" : undefined,
              hint: "Past their due date",
            },
            { label: "Borrowers", value: count(members.length), hint: `${count(figures.activeMembers)} active` },
          ]}
        />
      </section>

      <section aria-labelledby="period-h" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="period-h" className="text-muted text-sm font-semibold">{periodLabel}</h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Time period">
            {PERIODS.map(([key, label]) => (
              <Button
                key={key}
                variant={period === key ? "primary" : "ghost"}
                aria-pressed={period === key}
                onClick={() => setPeriod(key)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <KpiRow
          loading={loading}
          items={[
            { label: "Books borrowed", value: count(figures.borrowed.length), hint: `by ${count(figures.borrowers)} borrower${figures.borrowers === 1 ? "" : "s"}` },
            { label: "Books returned", value: count(figures.returned) },
            { label: "Fines collected", value: peso(figures.money.collected), hint: "Payments only" },
            { label: "Fines removed", value: peso(figures.money.waived), hint: `${peso(figures.money.owed)} still owed now` },
          ]}
        />
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Most borrowed books" action={<span className="text-muted text-xs">{periodLabel}</span>}>
          <Table
            caption={`Most borrowed books, ${periodLabel.toLowerCase()}`}
            columns={["Title", "Times borrowed"]}
            loading={loading}
            isEmpty={figures.topBooks.length === 0}
            empty={{ title: "Nothing borrowed in this period", body: "Choose a longer time to see more." }}
          >
            {figures.topBooks.map(({ key, count: n, first }) => (
              <tr key={key}>
                <td>
                  <p className="font-semibold">{first.book?.title ?? "Unknown title"}</p>
                  {first.book?.author && <p className="text-muted text-xs">{first.book.author}</p>}
                </td>
                <td>
                  <div className="flex items-center gap-3">
                    <span className="w-8 shrink-0 font-semibold tabular-nums">{count(n)}</span>
                    <InlineBar value={n} max={figures.topBooks[0]?.count ?? 0} />
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Top borrowers" action={<span className="text-muted text-xs">{periodLabel}</span>}>
          <Table
            caption={`Top borrowers, ${periodLabel.toLowerCase()}`}
            columns={["Borrower", "Books borrowed"]}
            loading={loading}
            isEmpty={figures.topBorrowers.length === 0}
            empty={{ title: "Nothing borrowed in this period", body: "Choose a longer time to see more." }}
          >
            {figures.topBorrowers.map(({ key, count: n, first }) => (
              <tr key={key}>
                <td>
                  <p className="font-semibold">{first.member?.name ?? "Unknown borrower"}</p>
                  {first.member?.studentId && <p className="text-muted text-xs">{first.member.studentId}</p>}
                </td>
                <td>
                  <div className="flex items-center gap-3">
                    <span className="w-8 shrink-0 font-semibold tabular-nums">{count(n)}</span>
                    <InlineBar value={n} max={figures.topBorrowers[0]?.count ?? 0} />
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Borrowed per month" action={<span className="text-muted text-xs">Last 6 months</span>}>
          <Table caption="Books borrowed per month, last 6 months" columns={["Month", "Books borrowed"]} loading={loading}>
            {figures.perMonth.map((m) => (
              <tr key={m.key}>
                <td className="whitespace-nowrap">{m.label}</td>
                <td>
                  <div className="flex items-center gap-3">
                    <span className="w-8 shrink-0 font-semibold tabular-nums">{count(m.value)}</span>
                    <InlineBar value={m.value} max={maxMonth} />
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Borrowing by account type" action={<span className="text-muted text-xs">{periodLabel}</span>}>
          {loading ? (
            <p className="text-muted text-sm">Loading…</p>
          ) : figures.byType.length === 0 ? (
            <EmptyState title="Nothing borrowed in this period" body="Choose a longer time to see more." />
          ) : (
            <RankedBars rows={figures.byType} caption={`Books borrowed by account type, ${periodLabel.toLowerCase()}`} unit="of borrowing" />
          )}
        </Card>
      </div>

      <p className="text-muted text-sm">
        Top lists show the 5 highest. “Fines collected” counts a fine on the day it is fully paid.
        {loansApi.data?.hasMore
          ? ` Borrowing figures cover the latest ${count(loans.length)} of ${count(loansApi.data.total)} borrowed books (since ${formatDate(loans[loans.length - 1]?.borrowedAt ?? "")}).`
          : ""}
      </p>
    </div>
  );
}
