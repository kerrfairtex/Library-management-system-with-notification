"use client";

import { useEffect, useMemo, useState } from "react";
import { canAccess, roleLabel } from "@/lib/permissions";
import type { EnrichedLoan } from "@/lib/utils";
import { apiJson, useApi } from "@/lib/hooks";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { daysUntil, formatDate, overdueFine } from "@/lib/utils";
import { dueHint, loanFilterFromQuery, matchesQuery, type LoanFilter } from "@/lib/loan-list";
import { Badge, Button, ButtonLink, Card, EmptyState, ErrorState, Notice, PageHeader, Table } from "@/components/ui";
import { statusLabel } from "@/lib/status-tone";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

const FILTERS: readonly (readonly [LoanFilter, string])[] = [
  ["all", "All"],
  // "Out now" = every book not back yet, overdue ones included, so it
  // matches "Books out now" on Borrow & return.
  ["active", "Out now"],
  ["overdue", "Overdue"],
  ["returned", "Returned"],
];

export default function LoansPage() {
  const { session: me } = useDeskSession();
  const {
    data: loansPage,
    loading,
    error,
    reload,
  } = useApi<{ data: EnrichedLoan[]; total: number; hasMore: boolean }>("/api/loans?pageSize=1000");
  const loans = useMemo(() => loansPage?.data ?? [], [loansPage]);

  const [filter, setFilter] = useState<LoanFilter>("all");
  const [query, setQuery] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionDone, setActionDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const canManageLoans = canAccess(me?.user, "loans.manage");

  // Links from other pages (e.g. "Overdue books" on Borrow & return) say
  // which list to open: /loans?filter=overdue.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const wanted = loanFilterFromQuery(new URLSearchParams(window.location.search).get("filter"));
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) setFilter(wanted); });
    return () => { cancelled = true; };
  }, []);

  const searched = useMemo(
    () =>
      loans.filter((loan) =>
        matchesQuery(query, loan.book?.title, loan.book?.author, loan.member?.name, loan.member?.studentId)
      ),
    [loans, query]
  );

  const counts = useMemo(() => {
    const c: Record<LoanFilter, number> = { all: searched.length, active: 0, overdue: 0, returned: 0 };
    for (const loan of searched) {
      if (loan.status === "returned") c.returned += 1;
      else {
        c.active += 1;
        if (loan.status === "overdue") c.overdue += 1;
      }
    }
    return c;
  }, [searched]);

  const filtered = useMemo(
    () =>
      filter === "all"
        ? searched
        : filter === "active"
          ? searched.filter((loan) => loan.status !== "returned")
          : searched.filter((loan) => loan.status === filter),
    [searched, filter]
  );

  const restricted = Boolean(me) && !canManageLoans;

  async function onAction(id: string, action: "return" | "renew", title: string) {
    if (!canManageLoans) return;
    setBusy(`${id}:${action}`);
    setActionError(null);
    setActionDone(null);
    try {
      const updated = await apiJson<{ dueAt?: string }>(`/api/loans/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      setActionDone(
        action === "renew"
          ? `Extended “${title}”. It’s now due ${formatDate(updated?.dueAt ?? "")}.`
          : `Checked in “${title}”.`
      );
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The borrowed book wasn’t updated. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Borrowed books"
        subtitle={
          restricted
            ? "Only librarians and admins can see borrowed books."
            : "Every borrowed book: extend due dates, check books in, and see what’s overdue."
        }
        action={
          canManageLoans ? (
            <div className="flex flex-wrap gap-2">
              <ButtonLink href="/circulation/checkout" variant="primary">
                Check out
              </ButtonLink>
              <ButtonLink href="/circulation/checkin">Check in</ButtonLink>
            </div>
          ) : undefined
        }
      />

      {restricted ? (
        <Card>
          <EmptyState
            title="Only for library staff"
            body={`Signed in as ${roleLabel(me!.user.role)}. Ask library staff to check out or check in books.`}
          />
        </Card>
      ) : (
        <Card>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Show borrowed books">
              {FILTERS.map(([key, label]) => (
                <Button
                  key={key}
                  variant={filter === key ? "primary" : "ghost"}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                  <span className="tabular-nums opacity-80"> {loading ? "" : counts[key].toLocaleString("en-US")}</span>
                </Button>
              ))}
            </div>
            <div className="lg:w-80">
              <label htmlFor="loan-q" className="sr-only">Search borrowed books</label>
              <input
                id="loan-q"
                type="search"
                className="field"
                placeholder="Book, author, borrower or ID number"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          {actionError && <ErrorState message={actionError} />}
          {actionDone && !actionError && <Notice tone="ok">{actionDone}</Notice>}

          <Table
            caption="Borrowed books"
            columns={["Book", "Borrower", "Borrowed", "Due", "Status", "Fine so far", { label: "Actions", hideLabel: true }]}
            loading={loading}
            error={error}
            onRetry={reload}
            isEmpty={filtered.length === 0}
            empty={
              query.trim()
                ? { title: "No matches", body: "Try another book title, borrower name or ID number." }
                : { title: "No borrowed books here", body: "Check out a book or pick another filter." }
            }
          >
            {filtered.map((loan) => {
              const due = daysUntil(loan.dueAt);
              const tone =
                loan.status === "overdue" ? "danger" : loan.status === "returned" ? "neutral" : due <= 3 ? "warn" : "info";
              const title = loan.book?.title ?? "this book";
              return (
                <tr key={loan.id}>
                  <td>
                    <p className="font-semibold">{loan.book?.title ?? "Unknown title"}</p>
                    {loan.book?.author && <p className="text-muted text-xs">{loan.book.author}</p>}
                  </td>
                  <td>
                    <p>{loan.member?.name ?? "Unknown borrower"}</p>
                    {loan.member?.studentId && (
                      <p className="text-muted text-xs">
                        {loan.member.studentId}
                        {loan.member.grade ? ` · ${loan.member.grade}` : ""}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap">{formatDate(loan.borrowedAt)}</td>
                  <td className="whitespace-nowrap">
                    {formatDate(loan.dueAt)}
                    {loan.status !== "returned" && <p className="text-muted text-xs">{dueHint(due)}</p>}
                  </td>
                  <td>
                    <Badge tone={tone}>{statusLabel(loan.status)}</Badge>
                  </td>
                  <td>
                    {loan.status === "overdue" ? (
                      <span className="font-semibold tabular-nums" title="This is only a guess. The final fine follows the borrower’s rules and is set when the book comes back.">
                        ₱{overdueFine(loan.dueAt)}
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td>
                    {loan.status !== "returned" && (
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="ghost"
                          busy={busy === `${loan.id}:renew`}
                          busyLabel="Extending…"
                          disabled={busy !== null && busy !== `${loan.id}:renew`}
                          onClick={() => onAction(loan.id, "renew", title)}
                          aria-label={`Extend ${title}`}
                        >
                          Extend
                        </Button>
                        <Button
                          variant="primary"
                          busy={busy === `${loan.id}:return`}
                          busyLabel="Checking in…"
                          disabled={busy !== null && busy !== `${loan.id}:return`}
                          onClick={() => onAction(loan.id, "return", title)}
                          aria-label={`Check in ${title}`}
                        >
                          Check in
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
          <p className="text-muted mt-3 text-xs">
            “Fine so far” is an estimate. The final fine follows the borrower’s rules and is set when the book comes back.
            {loansPage?.hasMore ? " Showing the latest 1,000 borrowed books." : ""}
          </p>
        </Card>
      )}
    </div>
  );
}
