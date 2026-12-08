"use client";

/*
 * Fines. Staff: every fine; take a payment (in full or in part) or waive
 * what's left, with a reason. Borrowers: their own fines.
 */

import { csrfHeaders, useApi } from "@/lib/hooks";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { formatDate } from "@/lib/utils";
import { useMemo, useState } from "react";
import { canAccess } from "@/lib/permissions";
import type { Fine, Member } from "@/lib/types";
import { statusLabel } from "@/lib/status-tone";
import { amountPaid, fineState, paymentProblem } from "@/lib/fine-money";
import { finesSummary } from "@/lib/dashboard-stats";
import { matchesQuery } from "@/lib/loan-list";
import { Badge, Button, Card, ErrorState, PageHeader, StatGrid, Table, useDialogs } from "@/components/ui";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

function peso(n: number) {
  return `₱${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

type View = "owed" | "settled" | "all";

const VIEWS: readonly (readonly [View, string])[] = [
  ["owed", "Still owed"],
  ["settled", "Paid or removed"],
  ["all", "All"],
];

function FineStatus({ fine }: { fine: Fine }) {
  switch (fineState(fine)) {
    case "owed":
      return <Badge tone="warn">Owed</Badge>;
    case "part-paid":
      return <Badge tone="warn">Part paid</Badge>;
    case "waived":
      return <Badge tone="neutral">Removed{fine.waivedAt ? ` ${formatDate(fine.waivedAt)}` : ""}</Badge>;
    default:
      return <Badge tone="ok">Paid{fine.paidAt ? ` ${formatDate(fine.paidAt)}` : ""}</Badge>;
  }
}

/** "What it's for": the charge type, its description, and a waiver reason. */
function Charge({ fine }: { fine: Fine }) {
  return (
    <>
      <p className="font-semibold">{statusLabel(fine.type)}</p>
      {fine.description && <p className="text-muted text-xs">{fine.description}</p>}
      {fine.waiveReason && <p className="text-muted text-xs">Why removed: {fine.waiveReason}</p>}
    </>
  );
}

/** Amount column: the charge, and what was paid or waived when part of it was. */
function Money({ fine }: { fine: Fine }) {
  const paid = amountPaid(fine);
  const waived = Number(fine.waivedAmount ?? 0);
  const partial = fine.amountOutstanding > 0 && paid > 0;
  return (
    <div className="text-right tabular-nums">
      <p>{peso(fine.amount)}</p>
      {partial && <p className="text-muted text-xs">{peso(paid)} paid</p>}
      {waived > 0 && waived < fine.amount && <p className="text-muted text-xs">{peso(waived)} removed</p>}
    </div>
  );
}

export default function FinesPage() {
  const { session: me } = useDeskSession();
  const canManage = me?.user ? canAccess(me.user, "loans.manage") : false;
  const { data, loading, error, reload } = useApi<{ fines: Fine[]; members: Member[] }>("/api/fines");
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<View>("owed");
  const [query, setQuery] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const dialogs = useDialogs();

  const all = useMemo(() => data?.fines ?? [], [data]);
  const members = useMemo(() => new Map((data?.members ?? []).map((m) => [m.id, m])), [data]);
  const summary = useMemo(() => finesSummary(all, new Date()), [all]);

  const searched = useMemo(
    () =>
      all.filter((f) => {
        const m = members.get(f.memberId);
        return matchesQuery(query, m?.name, m?.studentId, f.description, statusLabel(f.type));
      }),
    [all, members, query]
  );
  const counts = useMemo(() => {
    const owed = searched.filter((f) => f.amountOutstanding > 0).length;
    return { owed, settled: searched.length - owed, all: searched.length } satisfies Record<View, number>;
  }, [searched]);
  const shown = useMemo(() => {
    const rows =
      view === "all" ? searched : searched.filter((f) => (view === "owed" ? f.amountOutstanding > 0 : f.amountOutstanding <= 0));
    // Still owed: oldest first (longest waiting). Settled and All: newest first.
    return [...rows].sort((a, b) =>
      view === "owed" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)
    );
  }, [searched, view]);

  const nameOf = (f: Fine) => members.get(f.memberId)?.name ?? "Unknown borrower";

  async function patch(fine: Fine, payload: Record<string, unknown>, message: string) {
    setBusy(`${fine.id}:${payload.action}`);
    setActionError(null);
    setDone(null);
    try {
      const res = await fetch(`/api/fines/${fine.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...csrfHeaders() },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "That didn’t go through. Try again.");
      }
      setDone(message);
      reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "That didn’t go through. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function takePayment(fine: Fine) {
    const owed = fine.amountOutstanding;
    const entered = await dialogs.prompt({
      title: `Take a payment from ${nameOf(fine)}`,
      message: `${statusLabel(fine.type)} fine · ${peso(owed)} still owed. Enter what they paid now; a part payment leaves the rest owed.`,
      label: "Amount paid (₱)",
      initialValue: owed.toFixed(2),
      confirmLabel: "Save payment",
    });
    if (entered === null) return;
    const problem = paymentProblem(entered, owed);
    if (problem) {
      setDone(null);
      setActionError(problem);
      return;
    }
    const amount = Number(entered);
    const left = Math.round((owed - amount) * 100) / 100;
    await patch(
      fine,
      { action: "pay", amount },
      left > 0
        ? `Saved a ${peso(amount)} payment from ${nameOf(fine)}. ${peso(left)} is still owed.`
        : `Saved a ${peso(amount)} payment from ${nameOf(fine)}. This fine is paid.`
    );
  }

  async function waive(fine: Fine) {
    const reason = await dialogs.prompt({
      title: `Remove the ${peso(fine.amountOutstanding)} fine for ${nameOf(fine)}?`,
      message: "The borrower won’t owe this any more. It isn’t counted as money collected.",
      label: "Reason for removing it",
      multiline: true,
      confirmLabel: "Remove fine",
      danger: true,
    });
    if (reason === null) return;
    await patch(
      fine,
      { action: "forgive", reason: reason.trim() || undefined },
      `Removed the ${peso(fine.amountOutstanding)} fine for ${nameOf(fine)}.`
    );
  }

  if (!canManage) {
    const owed = all.reduce((sum, f) => sum + f.amountOutstanding, 0);
    const mine = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return (
      <div className="space-y-5">
        <PageHeader title="My fines" subtitle="Your fines and payments. Pay at the library desk." />
        <StatGrid
          wide={2}
          loading={loading}
          items={[
            {
              label: "Total you owe",
              value: peso(owed),
              tone: owed > 0 ? "danger" : undefined,
              status: owed > 0 ? "Unpaid" : undefined,
              hint: owed > 0 ? "Pay at the library desk" : "You’re all clear",
            },
          ]}
        />
        <Card title="Your fines">
          <Table
            caption="My fines"
            columns={["What for", "Date", "Amount", "Still owed", "Status"]}
            loading={loading}
            error={error}
            onRetry={reload}
            isEmpty={mine.length === 0}
            empty={{ title: "No fines", body: "Return books on time and this stays empty." }}
          >
            {mine.map((f) => (
              <tr key={f.id}>
                <td><Charge fine={f} /></td>
                <td className="whitespace-nowrap">{formatDate(f.createdAt)}</td>
                <td><Money fine={f} /></td>
                <td className="text-right font-semibold tabular-nums">{f.amountOutstanding > 0 ? peso(f.amountOutstanding) : "—"}</td>
                <td><FineStatus fine={f} /></td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Fines" subtitle="Take payments, remove fines, and see who still owes." />

      <StatGrid
        wide={3}
        loading={loading}
        items={[
          {
            label: "Still owed",
            value: peso(summary.outstanding),
            tone: summary.outstanding > 0 ? "danger" : undefined,
            status: summary.outstanding > 0 ? "Unpaid" : undefined,
          },
          { label: "Borrowers who owe", value: summary.membersOwing.toLocaleString("en-US") },
          { label: "Collected today", value: peso(summary.paidToday), hint: "Payments only, not removed fines" },
        ]}
      />

      {actionError && <ErrorState message={actionError} />}
      {done && (
        <p role="status" className="text-sm font-semibold">
          {done}
        </p>
      )}

      <Card>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Show fines">
            {VIEWS.map(([key, label]) => (
              <Button
                key={key}
                variant={view === key ? "primary" : "ghost"}
                aria-pressed={view === key}
                onClick={() => setView(key)}
              >
                {label}
                <span className="tabular-nums opacity-80"> {loading ? "" : counts[key].toLocaleString("en-US")}</span>
              </Button>
            ))}
          </div>
          <div className="lg:w-80">
            <label htmlFor="fines-q" className="sr-only">Search fines</label>
            <input
              id="fines-q"
              type="search"
              className="field"
              placeholder="Borrower, ID number or what it’s for"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <Table
          caption="Fines"
          columns={["Borrower", "What for", "Date", "Amount", "Still owed", "Status", { label: "Actions", hideLabel: true }]}
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={shown.length === 0}
          empty={
            query.trim()
              ? { title: "No matches", body: "Try another borrower name, ID number, or what the fine is for." }
              : view === "owed"
                ? { title: "Nobody owes anything", body: "New fines appear here when a book comes back late." }
                : { title: "No fines here", body: "Pick another filter to see the rest." }
          }
        >
          {shown.map((f) => {
            const m = members.get(f.memberId);
            const is = (a: string) => busy === `${f.id}:${a}`;
            const rowBusy = busy?.startsWith(`${f.id}:`) ?? false;
            return (
              <tr key={f.id}>
                <td>
                  <p>{m?.name ?? "Unknown borrower"}</p>
                  {m?.studentId && <p className="text-muted text-xs">{m.studentId}</p>}
                </td>
                <td><Charge fine={f} /></td>
                <td className="whitespace-nowrap">{formatDate(f.createdAt)}</td>
                <td><Money fine={f} /></td>
                <td className="text-right font-semibold tabular-nums">{f.amountOutstanding > 0 ? peso(f.amountOutstanding) : "—"}</td>
                <td><FineStatus fine={f} /></td>
                <td>
                  {f.amountOutstanding > 0 && (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="primary"
                        busy={is("pay")}
                        busyLabel="Saving…"
                        disabled={rowBusy && !is("pay")}
                        onClick={() => takePayment(f)}
                        aria-label={`Take a payment from ${m?.name ?? "this borrower"}`}
                      >
                        Take payment
                      </Button>
                      <Button
                        variant="ghost"
                        busy={is("forgive")}
                        busyLabel="Removing…"
                        disabled={rowBusy && !is("forgive")}
                        onClick={() => waive(f)}
                        aria-label={`Remove the fine for ${m?.name ?? "this borrower"}`}
                      >
                        Remove fine
                      </Button>
                    </div>
                  )}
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
