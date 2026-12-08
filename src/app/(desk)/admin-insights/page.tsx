"use client";

import { useEffect, useState } from "react";
import { useDeskSession } from "@/components/DeskSessionProvider";
import Link from "next/link";
import { buttonClass, Card, EmptyState, ErrorState, KpiRow, PageHeader, RankedBars, Table } from "@/components/ui";
import { roleLabel } from "@/lib/permissions";
import { roleCounts } from "@/lib/dashboard-stats";
import type { StudentCompletenessAudit, UserStatistics } from "@/lib/types";

export const dynamic = "force-dynamic";

type Filters = { role: string; status: string; departmentId: string; courseId: string; yearLevel: string; section: string };

const emptyFilters: Filters = { role: "", status: "", departmentId: "", courseId: "", yearLevel: "", section: "" };

export default function AdminInsightsPage() {
  const { session } = useDeskSession();
  const isAdmin = session?.user?.role === "admin";
  const [stats, setStats] = useState<UserStatistics | null>(null);
  const [audit, setAudit] = useState<StudentCompletenessAudit | null>(null);
  const [filters] = useState<Filters>(emptyFilters);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loading = isAdmin && !error && (!stats || !audit);

  // Async state updates happen in .then callbacks, never synchronously in the
  // effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    const query = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v).map(([k, v]) => [k, v])
    ).toString();
    Promise.all([
      fetch(`/api/admin/user-statistics${query ? `?${query}` : ""}`),
      fetch("/api/admin/student-completeness"),
    ]).then(async ([statsRes, auditRes]) => {
      if (!statsRes.ok || !auditRes.ok) throw new Error("The account summary didn’t load.");
      const [s, a] = await Promise.all([statsRes.json(), auditRes.json()]);
      if (!cancelled) {
        setStats(s as UserStatistics);
        setAudit(a as StudentCompletenessAudit);
      }
    }).catch(() => {
      if (!cancelled) setError("The account summary didn’t load. Try again in a moment.");
    });
    return () => { cancelled = true; };
  }, [isAdmin, filters, attempt]);

  function retry() {
    setError(null);
    setStats(null);
    setAudit(null);
    setAttempt((n) => n + 1);
  }

  if (session && !isAdmin) {
    return (
      <div>
        <PageHeader title="Account summary" />
        <Card>
          <EmptyState title="Admins only" body="Ask an admin if you need these account numbers." />
        </Card>
      </div>
    );
  }


  return (
    <div className="space-y-5">
      <PageHeader title="Account summary" subtitle="How many accounts there are, and which student records are missing details." />
      {error && <ErrorState message={error} onRetry={retry} />}
      <KpiRow
        loading={loading}
        items={[
          {
            label: "Total accounts",
            value: stats?.totalAccounts ?? "—",
            hint: stats ? `${stats.totalMemberProfiles.toLocaleString("en-US")} borrower records` : undefined,
          },
          { label: "Active", value: stats?.activeAccounts ?? "—" },
          {
            label: "Waiting for approval",
            value: stats?.pendingAccounts ?? "—",
            tone: stats?.pendingAccounts ? "warn" : undefined,
            status: "Approve in Borrowers",
          },
          {
            label: "Incomplete student records",
            value: stats?.incompleteStudentProfiles ?? "—",
            tone: stats?.incompleteStudentProfiles ? "warn" : undefined,
            status: "Review below",
          },
        ]}
      />
      <Card title="Accounts by role">
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading accounts by role">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-8 w-full" />
            ))}
          </div>
        ) : stats && stats.totalAccounts > 0 ? (
          <RankedBars
            caption="Accounts by role"
            unit="of accounts"
            rows={roleCounts(stats).map((r) => ({ key: r.role, label: roleLabel(r.role), value: r.count }))}
          />
        ) : (
          <EmptyState title="No accounts yet" body="Add borrowers on the Borrowers page, and staff in Staff accounts." />
        )}
      </Card>
      <Card title="Are student records complete?">
        {loading ? (
          <div className="space-y-2" aria-busy="true" aria-label="Checking student records">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-5 w-2/3" />
            ))}
          </div>
        ) : audit ? (
          <>
            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm sm:max-w-md">
              <dt className="text-muted">Student accounts</dt>
              <dd className="font-semibold">{audit.totalStudentAccounts}</dd>
              <dt className="text-muted">Student borrower records</dt>
              <dd className="font-semibold">{audit.totalStudentMembers}</dd>
              <dt className="text-muted">With a sign-in account</dt>
              <dd className="font-semibold">{audit.linkedStudentAccounts}</dd>
              <dt className="text-muted">Without a sign-in account</dt>
              <dd className="font-semibold">{audit.unlinkedStudentRecords}</dd>
              <dt className="text-muted">Complete records</dt>
              <dd className="font-semibold">{audit.completeStudentProfiles}</dd>
              <dt className="text-muted">Incomplete records</dt>
              <dd className="font-semibold">{audit.incompleteStudentProfiles}</dd>
              <dt className="text-muted">Student IDs used twice</dt>
              <dd className="font-semibold">{audit.duplicateStudentIds.length}</dd>
            </dl>
            {audit.recordsRequiringReview.length > 0 && (
              <div className="mt-5">
                <h3 className="mb-2 text-lg font-semibold">Records to review</h3>
                <Table caption="Student records to review" columns={["Name", "Missing details", { label: "Action", hideLabel: true }]}>
                  {audit.recordsRequiringReview.slice(0, 50).map((r) => (
                    <tr key={r.memberId}>
                      <td>{r.name}</td>
                      <td>{r.missingFields.join(", ")}</td>
                      <td>
                        <Link className={buttonClass("ghost")} href={`/members?edit=${r.memberId}`}>
                          Fix
                        </Link>
                      </td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}
          </>
        ) : null}
      </Card>
    </div>
  );
}
