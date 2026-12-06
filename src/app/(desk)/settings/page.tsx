"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useApi } from "@/lib/hooks";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { apiJson } from "@/lib/hooks";
import { Badge, Button, Card, EmptyState, ErrorState, Modal, Notice, PageHeader, Table, useDialogs } from "@/components/ui";
import { statusLabel } from "@/lib/status-tone";
import type { CirculationRule, MemberType } from "@/lib/types";
import { resolveDeploymentOrigin } from "@/lib/deploy-config";

// Same check the shell uses to decide whether to show the 3D bookshelf link.
const SHELF_CONFIG = resolveDeploymentOrigin(process.env.NEXT_PUBLIC_SHELF_ORIGIN, "NEXT_PUBLIC_SHELF_ORIGIN");

export const dynamic = "force-dynamic";

type CirculationSettings = {
  loan_period_days: number;
  loan_period_options: number[];
  max_loan_days: number;
  pickup_window_days: number;
  overdue_alert_cooldown_days: number;
  due_soon_window_days: number;
  max_renewal_days: number;
};

const defaultSettings: CirculationSettings = {
  loan_period_days: 14,
  loan_period_options: [7, 14, 21, 30],
  max_loan_days: 60,
  pickup_window_days: 3,
  overdue_alert_cooldown_days: 4,
  due_soon_window_days: 3,
  max_renewal_days: 60,
};

const emptyRuleForm = {
  memberType: "student" as MemberType,
  loanDays: 14,
  renewalDays: 7,
  maxRenewals: 2,
  maxLoans: 3,
  finePerDay: 1.00,
};

export default function SettingsPage() {
  const { session: me } = useDeskSession();
  const isAdmin = me?.user?.role === "admin";

  const { data, loading, error, reload } = useApi<CirculationSettings>("/api/settings/circulation");
  const { data: rulesData, loading: rulesLoading, error: rulesError, reload: reloadRules } =
    useApi<{ circulationRules: CirculationRule[] }>("/api/circulation-rules");

  const [form, setForm] = useState<CirculationSettings>(defaultSettings);

  // Apply fetched values asynchronously (microtask), not synchronously in the
  // effect body. This preserves the original behavior without cascading renders.
  useEffect(() => {
    if (!data) return;
    const values: CirculationSettings = {
      loan_period_days: data.loan_period_days ?? 14,
      loan_period_options: data.loan_period_options ?? [7, 14, 21, 30],
      max_loan_days: data.max_loan_days ?? 60,
      pickup_window_days: data.pickup_window_days ?? 3,
      overdue_alert_cooldown_days: data.overdue_alert_cooldown_days ?? 4,
      due_soon_window_days: data.due_soon_window_days ?? 3,
      max_renewal_days: data.max_renewal_days ?? 60,
    };
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) setForm(values); });
    return () => { cancelled = true; };
  }, [data]);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<CirculationRule | null>(null);
  const [ruleForm, setRuleForm] = useState(emptyRuleForm);
  const [ruleBusy, setRuleBusy] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const dialogs = useDialogs();

  if (!isAdmin) {
    return (
      <div>
        <PageHeader title="System settings" subtitle="Only administrators can change system settings." />
        <Card>
          <EmptyState
            title="Admins only"
            body="Ask an admin to change your role if you need to manage system settings."
          />
        </Card>
      </div>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    setSuccess(false);

    try {
      await apiJson("/api/settings/circulation", {
        method: "PATCH",
        body: JSON.stringify(form),
      });
      setSuccess(true);
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  function handleOptionsChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    try {
      const parsed = JSON.parse(e.target.value);
      if (Array.isArray(parsed) && parsed.every((v) => typeof v === "number")) {
        setForm((f) => ({ ...f, loan_period_options: parsed }));
      }
    } catch {
      // Ignore invalid JSON
    }
  }

  function openCreateRule() {
    setEditingRule(null);
    setRuleForm(emptyRuleForm);
    setRuleError(null);
    setRuleModalOpen(true);
  }

  function openEditRule(rule: CirculationRule) {
    setEditingRule(rule);
    setRuleForm({
      memberType: rule.memberType,
      loanDays: rule.loanDays,
      renewalDays: rule.renewalDays,
      maxRenewals: rule.maxRenewals,
      maxLoans: rule.maxLoans,
      finePerDay: rule.finePerDay,
    });
    setRuleError(null);
    setRuleModalOpen(true);
  }

  async function saveRule(e: FormEvent) {
    e.preventDefault();
    setRuleBusy(true);
    setRuleError(null);
    try {
      // Editing goes to the rule's own address; adding goes to the list.
      await apiJson(
        editingRule ? `/api/circulation-rules/${encodeURIComponent(editingRule.memberType)}` : "/api/circulation-rules",
        { method: editingRule ? "PATCH" : "POST", body: JSON.stringify({ ...ruleForm }) }
      );
      setRuleModalOpen(false);
      await reloadRules();
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setRuleBusy(false);
    }
  }

  async function deleteRule(memberType: MemberType) {
    const ok = await dialogs.confirm({
      title: `Delete the ${statusLabel(memberType).toLowerCase()} rule?`,
      message: "This account type will use the general rules below.",
      confirmLabel: "Delete rule",
      danger: true,
    });
    if (!ok) return;
    setActionError(null);
    try {
      await apiJson(`/api/circulation-rules/${encodeURIComponent(memberType)}`, { method: "DELETE" });
      await reloadRules();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The rule wasn’t deleted. Try again.");
    }
  }

  return (
    <div>
      <PageHeader
        title="System settings"
        subtitle="Borrowing rules for each account type, and the 3D bookshelf link."
        action={
          <Button variant="primary" onClick={openCreateRule}>
            Add borrowing rule
          </Button>
        }
      />

      <section className="panel mb-5 p-4 md:p-5" aria-labelledby="bookshelf-setting">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="bookshelf-setting" className="text-lg font-semibold">3D bookshelf</h2>
          <Badge tone={SHELF_CONFIG.ok ? "ok" : "warn"}>{SHELF_CONFIG.ok ? "Connected" : "Not configured"}</Badge>
        </div>
        {SHELF_CONFIG.ok ? (
          <p className="mt-2 text-sm">
            Borrowers and staff see a &ldquo;3D bookshelf&rdquo; link in the menu that opens{" "}
            <a className="link break-all" href={SHELF_CONFIG.value} target="_blank" rel="noreferrer noopener">
              {SHELF_CONFIG.value}
            </a>.
          </p>
        ) : (
          <p className="mt-2 text-sm">
            The menu link is hidden until the bookshelf address is set. Add{" "}
            <code>NEXT_PUBLIC_SHELF_ORIGIN</code> (for example <code>https://shelf.example.edu</code>) to the
            deployment&rsquo;s environment variables and redeploy. ({SHELF_CONFIG.error})
          </p>
        )}
      </section>

      <div className="panel p-4 md:p-5">
        {error && <ErrorState message={error} />}
        {formError && <ErrorState message={formError} />}
        {actionError && <ErrorState message={actionError} />}
        {success && <Notice>Settings saved.</Notice>}

        {/* Circulation Rules Section */}
        <section className="space-y-4 mb-8">
          <h2 className="text-lg font-semibold">Borrowing rules by account type</h2>
          {rulesError && <ErrorState message={rulesError} onRetry={reloadRules} />}
          <Table
            caption="Borrowing rules by account type"
            columns={["Account type", "Days to borrow", "Days per extension", "Max extensions", "Max books", "Fine/day (₱)", { label: "Actions", hideLabel: true }]}
            loading={rulesLoading}
            isEmpty={!rulesData?.circulationRules || rulesData.circulationRules.length === 0}
            empty={{ title: "No rules yet", body: "Every account type uses the general rules below. Add a rule to override them." }}
          >
                {rulesData?.circulationRules?.map((rule) => (
                  <tr key={rule.memberType}>
                    <td className="font-semibold">{statusLabel(rule.memberType)}</td>
                    <td>{rule.loanDays}</td>
                    <td>{rule.renewalDays}</td>
                    <td>{rule.maxRenewals}</td>
                    <td>{rule.maxLoans}</td>
                    <td>₱{rule.finePerDay.toFixed(2)}</td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="ghost" onClick={() => openEditRule(rule)}>
                          Edit
                        </Button>
                        <Button variant="danger" onClick={() => deleteRule(rule.memberType)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
          </Table>
        </section>

        {/* Global Settings Section */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">General borrowing rules</h2>
          <p className="text-sm text-gray-500">
            The most books and the fine per day are set for each account type in the rules above.
          </p>

          <form onSubmit={onSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label" htmlFor="loan_period_days">
                  Usual days to borrow
                </label>
                <input
                  id="loan_period_days"
                  type="number"
                  min="1"
                  max="60"
                  className="field"
                  value={form.loan_period_days}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      loan_period_days: parseInt(e.target.value) || 1,
                    }))
                  }
                />
                <p className="text-sm text-gray-500 mt-1">
                  Default number of days when checking out a book.
                </p>
              </div>

              <div>
                <label className="label" htmlFor="loan_period_options">
                  Choices for days to borrow (JSON list)
                </label>
                <textarea
                  id="loan_period_options"
                  className="field font-mono text-sm"
                  rows={2}
                  value={JSON.stringify(form.loan_period_options)}
                  onChange={handleOptionsChange}
                />
                <p className="text-sm text-gray-500 mt-1">
                  Day choices librarians can pick when lending. Format: [7, 14, 21, 30]
                </p>
              </div>

              <div>
                <label className="label" htmlFor="max_loan_days">
                  Most days a book can be borrowed
                </label>
                <input
                  id="max_loan_days"
                  type="number"
                  min="1"
                  max="365"
                  className="field"
                  value={form.max_loan_days}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      max_loan_days: parseInt(e.target.value) || 1,
                    }))
                  }
                />
                <p className="text-sm text-gray-500 mt-1">
                  The longest a book can be borrowed, extensions included.
                </p>
              </div>

              <div>
                <label className="label" htmlFor="pickup_window_days">
                  Pickup Window (days)
                </label>
                <input
                  id="pickup_window_days"
                  type="number"
                  min="1"
                  max="30"
                  className="field"
                  value={form.pickup_window_days}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      pickup_window_days: parseInt(e.target.value) || 1,
                    }))
                  }
                />
                <p className="text-sm text-gray-500 mt-1">
                  Days to pick up an approved borrow request before it expires.
                </p>
              </div>

              <div>
                <label className="label" htmlFor="overdue_alert_cooldown_days">
                  Overdue Alert Cooldown (days)
                </label>
                <input
                  id="overdue_alert_cooldown_days"
                  type="number"
                  min="1"
                  max="30"
                  className="field"
                  value={form.overdue_alert_cooldown_days}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      overdue_alert_cooldown_days: parseInt(e.target.value) || 1,
                    }))
                  }
                />
                <p className="text-sm text-gray-500 mt-1">
                  Minimum days between duplicate overdue notifications.
                </p>
              </div>

              <div>
                <label className="label" htmlFor="due_soon_window_days">
                  Due Soon Window (days)
                </label>
                <input
                  id="due_soon_window_days"
                  type="number"
                  min="1"
                  max="30"
                  className="field"
                  value={form.due_soon_window_days}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      due_soon_window_days: parseInt(e.target.value) || 1,
                    }))
                  }
                />
                <p className="text-sm text-gray-500 mt-1">
                  Days before due date to send {"\u201c"}due soon{"\u201d"} reminder.
                </p>
              </div>

              <div>
                <label className="label" htmlFor="max_renewal_days">
                  Most days per extension
                </label>
                <input
                  id="max_renewal_days"
                  type="number"
                  min="1"
                  max="60"
                  className="field"
                  value={form.max_renewal_days}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      max_renewal_days: parseInt(e.target.value) || 1,
                    }))
                  }
                />
                <p className="text-sm text-gray-500 mt-1">
                  The most extra days one extension can add.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--line)] pt-4">
              <Button type="submit" variant="primary"
                disabled={busy}
              >
                {busy ? "Saving…" : "Save settings"}
              </Button>
            </div>
          </form>
        </section>
      </div>

      {/* Rule Modal */}
      <Modal
        open={ruleModalOpen}
        title={editingRule ? "Edit borrowing rule" : "Add borrowing rule"}
        onClose={() => setRuleModalOpen(false)}
      >
        <form onSubmit={saveRule} className="space-y-3">
          {ruleError && <ErrorState message={ruleError} />}
          <div>
            <label className="label" htmlFor="memberType">
              Member Type *
            </label>
            <select
              id="memberType"
              className="field"
              value={ruleForm.memberType}
              onChange={(e) => setRuleForm((f) => ({ ...f, memberType: e.target.value as MemberType }))}
              disabled={!!editingRule}
            >
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="teacher">Teacher</option>
              <option value="staff">Staff</option>
                          </select>
            {editingRule && <p className="text-xs text-gray-500 mt-1">Member type cannot be changed for existing rules.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="loanDays">Days to borrow *</label>
              <input
                id="loanDays"
                type="number"
                min="1"
                max="365"
                className="field"
                required
                value={ruleForm.loanDays}
                onChange={(e) => setRuleForm((f) => ({ ...f, loanDays: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="label" htmlFor="renewalDays">Days per extension *</label>
              <input
                id="renewalDays"
                type="number"
                min="1"
                max="60"
                className="field"
                required
                value={ruleForm.renewalDays}
                onChange={(e) => setRuleForm((f) => ({ ...f, renewalDays: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="label" htmlFor="maxRenewals">Max extensions *</label>
              <input
                id="maxRenewals"
                type="number"
                min="0"
                max="10"
                className="field"
                required
                value={ruleForm.maxRenewals}
                onChange={(e) => setRuleForm((f) => ({ ...f, maxRenewals: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="label" htmlFor="maxLoans">Max books *</label>
              <input
                id="maxLoans"
                type="number"
                min="1"
                max="20"
                className="field"
                required
                value={ruleForm.maxLoans}
                onChange={(e) => setRuleForm((f) => ({ ...f, maxLoans: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="label" htmlFor="finePerDay">Fine per Day (₱) *</label>
              <input
                id="finePerDay"
                type="number"
                min="0"
                max="100"
                step="0.01"
                className="field"
                required
                value={ruleForm.finePerDay}
                onChange={(e) => setRuleForm((f) => ({ ...f, finePerDay: Number(e.target.value) }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setRuleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={ruleBusy}>
              {ruleBusy ? "Saving…" : editingRule ? "Update Rule" : "Create Rule"}
            </Button>
          </div>
        </form>
      </Modal>
      {dialogs.element}
    </div>
  );
}
