"use client";

/*
 * Reservations & borrow requests: the staff queue. Staff approve or reject
 * requests, set a copy aside for the next reservation, lend what's ready,
 * and cancel. Borrowers have their reservations (with pause, resume and
 * their place in line) on My borrowed books, so /holds sends them there.
 */

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { csrfHeaders, useApi } from "@/lib/hooks";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { formatDate } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { statusLabel, statusTone } from "@/lib/status-tone";
import { holdView, queuePositions } from "@/lib/hold-queue";
import { matchesQuery } from "@/lib/loan-list";
import { queueRows, type QueueFilter, type QueueRow } from "@/lib/reservation-queue";
import { Badge, Button, ButtonLink, Card, ErrorState, PageHeader, Table, useDialogs } from "@/components/ui";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

type BorrowRequestRow = {
  id: string;
  bookId: string;
  memberId: string;
  status: string;
  priority: number;
  placedAt: string;
  kind?: string;
  expiresAt?: string | null;
  isbn: string | null;
  bookTitle: string;
  bookAuthor: string | null;
  memberName: string;
  memberEmail: string | null;
};

type HoldRow = {
  id: string;
  book_id: string;
  member_id: string;
  status: string;
  priority: number;
  placed_at: string;
  kind?: string;
  expires_at?: string | null;
  suspended_at?: string | null;
};

const FILTERS: readonly (readonly [QueueFilter, string])[] = [
  ["all", "All"],
  ["ready", "Ready for pickup"],
  ["approve", "To approve"],
  ["waiting", "Waiting in line"],
];

export default function HoldsPage() {
  const router = useRouter();
  const { session: me, loading: sessionLoading } = useDeskSession();
  const canManage = me?.user ? canAccess(me.user, "loans.manage") : false;
  const isBorrower = Boolean(me?.user) && !canManage;

  // Borrowers manage their reservations on My borrowed books.
  useEffect(() => {
    if (isBorrower) router.replace("/my-loans#holds");
  }, [isBorrower, router]);

  const { data, loading, error, reload } = useApi<{ holds: HoldRow[] }>(canManage ? "/api/holds" : null);
  const requestsApi = useApi<{ requests: BorrowRequestRow[] }>(canManage ? "/api/borrow-requests" : null);
  const { data: booksData } = useApi<{ books: { id: string; title: string; author?: string | null }[] }>(
    canManage ? "/api/books" : null
  );
  // /api/members returns a plain array (staff only).
  const { data: membersData } = useApi<{ id: string; name: string; studentId?: string | null }[]>(
    canManage ? "/api/members" : null
  );
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const dialogs = useDialogs();

  const isLoading = sessionLoading || loading || requestsApi.loading;
  const loadError = error || requestsApi.error;
  const reloadAll = () => {
    void reload();
    void requestsApi.reload();
  };

  const rows = useMemo(() => {
    const books = new Map((booksData?.books ?? []).map((b) => [b.id, b]));
    const members = new Map((Array.isArray(membersData) ? membersData : []).map((m) => [m.id, m]));
    // /api/holds also returns open borrow requests; they're listed once,
    // from /api/borrow-requests.
    const holds = (data?.holds ?? []).filter((h) => h.kind !== "borrow_request");
    const positions = queuePositions(holds);
    return queueRows(
      holds.map((h) => {
        const view = holdView(h, positions[h.id], formatDate);
        return {
          id: h.id,
          isRequest: false,
          status: h.status,
          paused: Boolean(h.suspended_at),
          title: books.get(h.book_id)?.title ?? "Unknown title",
          author: books.get(h.book_id)?.author ?? null,
          borrower: members.get(h.member_id)?.name ?? "Unknown borrower",
          borrowerId: members.get(h.member_id)?.studentId ?? null,
          placedAt: h.placed_at,
          pickupBy: h.expires_at ?? null,
          label: view.label,
          tone: view.tone,
        };
      }),
      (requestsApi.data?.requests ?? []).map((r) => ({
        id: r.id,
        isRequest: true,
        status: r.status,
        paused: false,
        title: r.bookTitle || books.get(r.bookId)?.title || "Unknown title",
        author: r.bookAuthor ?? books.get(r.bookId)?.author ?? null,
        borrower: r.memberName || members.get(r.memberId)?.name || "Unknown borrower",
        borrowerId: members.get(r.memberId)?.studentId ?? null,
        placedAt: r.placedAt,
        pickupBy: r.expiresAt ?? null,
        label:
          r.status === "ready"
            ? r.expiresAt
              ? `Ready — pick up by ${formatDate(r.expiresAt)}`
              : "Ready for pickup"
            : r.status === "pending"
              ? "Needs approval"
              : statusLabel(r.status),
        tone: r.status === "ready" ? "ok" : r.status === "pending" ? "warn" : statusTone(r.status),
      }))
    );
  }, [data, requestsApi.data, booksData, membersData]);

  const searched = useMemo(
    () => rows.filter((r) => matchesQuery(query, r.title, r.author, r.borrower, r.borrowerId)),
    [rows, query]
  );
  const counts = useMemo(() => {
    const c: Record<QueueFilter, number> = { all: searched.length, ready: 0, approve: 0, waiting: 0 };
    for (const r of searched) c[r.group] += 1;
    return c;
  }, [searched]);
  const shown = filter === "all" ? searched : searched.filter((r) => r.group === filter);

  async function send(row: QueueRow, action: string, extra: Record<string, unknown> = {}, message?: string) {
    setBusy(`${row.id}:${action}`);
    setActionError(null);
    setDone(null);
    try {
      const res = await fetch(row.isRequest ? "/api/borrow-requests" : "/api/holds", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...csrfHeaders() },
        body: JSON.stringify({ id: row.id, action, ...extra }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "That didn’t go through. Try again.");
      }
      if (message) setDone(message);
      reloadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "That didn’t go through. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function reject(row: QueueRow) {
    const reason = await dialogs.prompt({
      title: "Reject this request?",
      message: `${row.borrower} gets a notice. Adding a reason helps them understand.`,
      label: "Reason (optional)",
      multiline: true,
      confirmLabel: "Reject request",
      danger: true,
    });
    if (reason === null) return;
    await send(row, "reject", { reason: reason.trim() || undefined }, `Rejected ${row.borrower}’s request for “${row.title}”.`);
  }

  async function cancel(row: QueueRow) {
    const ok = await dialogs.confirm({
      title: row.isRequest ? "Cancel this borrow request?" : "Cancel this reservation?",
      message:
        row.status === "ready"
          ? `The copy set aside for ${row.borrower} goes back on the shelf, or to the next borrower in line.`
          : `${row.borrower} loses their place for “${row.title}”.`,
      confirmLabel: row.isRequest ? "Cancel request" : "Cancel reservation",
      danger: true,
    });
    if (!ok) return;
    await send(row, "cancel", {}, `Cancelled ${row.borrower}’s ${row.isRequest ? "request" : "reservation"} for “${row.title}”.`);
  }

  if (!canManage) {
    return (
      <div>
        <PageHeader title="Reservations" subtitle={isBorrower ? "Opening your reservations…" : "Loading…"} />
        {isBorrower && (
          <Card>
            <p>
              Your reservations are on <a className="link" href="/my-loans#holds">My borrowed books</a>.
            </p>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Reservations & requests"
        subtitle="Approve borrow requests, set a copy aside for the next borrower in line, and check out books that are ready for pickup."
        action={<ButtonLink href="/circulation">Back to Borrow & return</ButtonLink>}
      />
      {actionError && <ErrorState message={actionError} />}
      {done && (
        <p role="status" className="mb-3 text-sm font-semibold">
          {done}
        </p>
      )}
      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Show reservations and requests">
            {FILTERS.map(([key, label]) => (
              <Button
                key={key}
                variant={filter === key ? "primary" : "ghost"}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
                <span className="tabular-nums opacity-80"> {isLoading ? "" : counts[key].toLocaleString("en-US")}</span>
              </Button>
            ))}
          </div>
          <div className="lg:w-80">
            <label htmlFor="holds-q" className="sr-only">Search reservations and requests</label>
            <input
              id="holds-q"
              type="search"
              className="field"
              placeholder="Book, author, borrower or ID number"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <Table
          caption="Reservations and borrow requests"
          columns={["Book", "Borrower", "Type", "Date", "Status", { label: "Actions", hideLabel: true }]}
          loading={isLoading}
          error={loadError}
          onRetry={reloadAll}
          isEmpty={shown.length === 0}
          empty={
            query.trim()
              ? { title: "No matches", body: "Try another book title, borrower name or ID number." }
              : filter === "all"
                ? { title: "No reservations or requests", body: "New reservations and borrow requests appear here." }
                : { title: "Nothing here right now", body: "Pick another filter to see the rest." }
          }
        >
          {shown.map((row) => {
            const rowBusy = busy?.startsWith(`${row.id}:`) ?? false;
            const is = (action: string) => busy === `${row.id}:${action}`;
            const off = (action: string) => rowBusy && !is(action);
            return (
              <tr key={`${row.isRequest ? "r" : "h"}-${row.id}`}>
                <td>
                  <p className="font-semibold">{row.title}</p>
                  {row.author && <p className="text-muted text-xs">{row.author}</p>}
                </td>
                <td>
                  <p>{row.borrower}</p>
                  {row.borrowerId && <p className="text-muted text-xs">{row.borrowerId}</p>}
                </td>
                <td>{row.isRequest ? "Borrow request" : "Reservation"}</td>
                <td className="whitespace-nowrap">{formatDate(row.placedAt)}</td>
                <td>
                  <Badge tone={row.tone}>{row.label}</Badge>
                </td>
                <td>
                  <div className="flex flex-wrap justify-end gap-2">
                    {row.isRequest && row.status === "pending" && (
                      <>
                        <Button
                          variant="primary"
                          busy={is("approve")}
                          busyLabel="Approving…"
                          disabled={off("approve")}
                          onClick={() => send(row, "approve", {}, `Approved. “${row.title}” is set aside for ${row.borrower}, who gets a notice.`)}
                          aria-label={`Approve ${row.borrower}’s request for ${row.title}`}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          disabled={rowBusy}
                          onClick={() => reject(row)}
                          aria-label={`Reject ${row.borrower}’s request for ${row.title}`}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {row.isRequest && row.status === "ready" && (
                      <Button
                        variant="primary"
                        busy={is("checkout")}
                        busyLabel="Lending…"
                        disabled={off("checkout")}
                        onClick={() => send(row, "checkout", {}, `Checked out “${row.title}” to ${row.borrower}.`)}
                        aria-label={`Check out ${row.title} to ${row.borrower}`}
                      >
                        Check out
                      </Button>
                    )}
                    {!row.isRequest && row.status === "pending" && !row.paused && (
                      <Button
                        variant="primary"
                        busy={is("fulfill")}
                        busyLabel="Setting aside…"
                        disabled={off("fulfill")}
                        onClick={() => send(row, "fulfill", {}, `“${row.title}” is set aside for ${row.borrower}, who gets a notice to pick it up.`)}
                        aria-label={`Set aside a copy of ${row.title} for ${row.borrower}`}
                        title="Put a copy aside for this borrower and tell them it’s ready"
                      >
                        Set aside a copy
                      </Button>
                    )}
                    {!row.isRequest && row.status === "ready" && (
                      <ButtonLink href="/circulation/checkout" variant="primary">
                        Check out
                      </ButtonLink>
                    )}
                    {(row.status === "ready" || (!row.isRequest && row.status === "pending")) && (
                      <Button
                        variant="ghost"
                        busy={is("cancel")}
                        busyLabel="Cancelling…"
                        disabled={off("cancel")}
                        onClick={() => cancel(row)}
                        aria-label={`Cancel ${row.borrower}’s ${row.isRequest ? "request" : "reservation"} for ${row.title}`}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      </Card>
      {dialogs.element}
    </div>
  );
}
