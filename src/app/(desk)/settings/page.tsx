"use client";

/*
 * System settings (admins): borrowing rules for each account type, and the
 * library-wide limits and reminder timings.
 */

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { apiJson, useApi } from "@/lib/hooks";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { Button, Card, EmptyState, ErrorState, FormField, Modal, PageHeader, Table, useDialogs } from "@/components/ui";
import { statusLabel } from "@/lib/status-tone";
import type { CirculationRule, MemberType } from "@/lib/types";
import {
  CIRCULATION_DEFAULTS,
  SETTING_LABELS,
  parseCirculationSetting,
  parseDayChoices,
  settingsConflict,
  type CirculationSettings,
} from "@/lib/circulation-settings";

export const dynamic = "force-dynamic";

type NumberKey = Exclude<keyof CirculationSettings, "loan_period_options">;
/** The form keeps what the admin typed, so a field can be emptied while typing. */
type SettingsForm = Record<NumberKey, string> & { loan_period_options: string };

// No teacher: those accounts were retired (faculty covers teaching staff).
const ACCOUNT_TYPES: MemberType[] = ["student", "faculty", "staff"];

const FIELDS: { heading: string; items: { key: keyof SettingsForm; hint: string; min: number; max: number }[] }[] = [
  {
    heading: "Borrowing",
    items: [
      { key: "loan_period_days", hint: "Filled in when checking out a book.", min: 1, max: 365 },
      { key: "loan_period_options", hint: "Quick choices on the Check out page, separated by commas.", min: 1, max: 365 },
      { key: "max_loan_days", hint: "The longest a book can be out, extensions included.", min: 1, max: 365 },
      { key: "max_renewal_days", hint: "The most extra days a single extension can add.", min: 1, max: 365 },
    ],
  },
  {
    heading: "Reservations",
    items: [
      {
        key: "pickup_window_days",
        hint: "How long a set-aside copy waits for the borrower before it goes to the next person.",
        min: 1,
        max: 30,
      },
    ],
  },
  {
    heading: "Reminders",
    items: [
      { key: "due_soon_window_days", hint: "When the “due soon” notice goes out.", min: 1, max: 30 },
      { key: "overdue_alert_cooldown_days", hint: "So a borrower with a late book doesn’t get a notice every day.", min: 1, max: 30 },
    ],
  },
];

function toForm(s: CirculationSettings): SettingsForm {
  return {
    loan_period_days: String(s.loan_period_days),
    loan_period_options: s.loan_period_options.join(", "),
    max_loan_days: String(s.max_loan_days),
    max_renewal_days: String(s.max_renewal_days),
    pickup_window_days: String(s.pickup_window_days),
    due_soon_window_days: String(s.due_soon_window_days),
    overdue_alert_cooldown_days: String(s.overdue_alert_cooldown_days),
  };
}

/** Checks every field; returns clean settings or per-field messages. */
function readForm(form: SettingsForm): { settings: CirculationSettings | null; errors: Partial<Record<keyof SettingsForm, string>> } {
  const errors: Partial<Record<keyof SettingsForm, string>> = {};
  const out: Partial<CirculationSettings> = {};
  const choices = parseDayChoices(form.loan_period_options);
  if (choices.ok) out.loan_period_options = choices.value;
  else errors.loan_period_options = choices.error;
  for (const key of Object.keys(form) as (keyof SettingsForm)[]) {
    if (key === "loan_period_options") continue;
    const raw = form[key].trim();
    const parsed = parseCirculationSetting(key, raw === "" ? null : raw);
    if (parsed.ok) (out as Record<string, unknown>)[key] = parsed.value;
    else errors[key] = parsed.error;
  }
  return { settings: Object.keys(errors).length ? null : (out as CirculationSettings), errors };
}

const emptyRuleForm = {
  memberType: "student" as MemberType,
  loanDays: 14,
  renewalDays: 7,
  maxRenewals: 2,
  maxLoans: 3,
  finePerDay: 5,
};

export default function SettingsPage() {
  const { session: me } = useDeskSession();
  const isAdmin = me?.user?.role === "admin";

  const { data, loading, error, reload } = useApi<CirculationSettings>(isAdmin ? "/api/settings/circulation" : null);
  const { data: rulesData, loading: rulesLoading, error: rulesError, reload: reloadRules } =
    useApi<{ circulationRules: CirculationRule[] }>(isAdmin ? "/api/circulation-rules" : null);

  const saved = useMemo(() => toForm({ ...CIRCULATION_DEFAULTS, ...(data ?? {}) }), [data]);
  const [form, setForm] = useState<SettingsForm>(saved);
  // Apply fetched values asynchronously (microtask), not synchronously in the
  // effect body, so loading them doesn't cascade renders.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) setForm(saved); });
    return () => { cancelled = true; };
  }, [saved]);

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof SettingsForm, string>>>({});
  const [success, setSuccess] = useState(false);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<CirculationRule | null>(null);
  const [ruleForm, setRuleForm] = useState(emptyRuleForm);
  const [ruleBusy, setRuleBusy] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [ruleDone, setRuleDone] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const dialogs = useDialogs();

  // The database still holds an unused teacher rule; show only types in use.
  const rules = (rulesData?.circulationRules ?? []).filter((r) => ACCOUNT_TYPES.includes(r.memberType));
  const typesWithoutRule = ACCOUNT_TYPES.filter((t) => !rules.some((r) => r.memberType === t));
  const dirty = (Object.keys(form) as (keyof SettingsForm)[]).some((k) => form[k].trim() !== saved[k].trim());
  // Never let the defaults shown while loading be saved over the real values.
  const formReady = Boolean(data) && !loading;

  if (!isAdmin) {
    return (
      <div>
        <PageHeader title="System settings" subtitle="Only admins can change system settings." />
        <Card>
          <EmptyState title="Admins only" body="Ask an admin to change your role if you need to manage system settings." />
        </Card>
      </div>
    );
  }

  function setField(key: keyof SettingsForm, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setSuccess(false);
    setFieldErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!formReady) return;
    setFormError(null);
    setSuccess(false);
    const { settings, errors } = readForm(form);
    setFieldErrors(errors);
    if (!settings) {
      setFormError("Fix the highlighted settings, then save again.");
      return;
    }
    const conflict = settingsConflict(settings);
    if (conflict) {
      setFormError(conflict);
      return;
    }
    setBusy(true);
    try {
      await apiJson("/api/settings/circulation", { method: "PATCH", body: JSON.stringify(settings) });
      setSuccess(true);
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "The settings weren’t saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function openCreateRule() {
    setEditingRule(null);
    setRuleForm({ ...emptyRuleForm, memberType: typesWithoutRule[0] ?? "student" });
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
    setRuleDone(null);
    try {
      // Editing goes to the rule's own address; adding goes to the list.
      await apiJson(
        editingRule ? `/api/circulation-rules/${encodeURIComponent(editingRule.memberType)}` : "/api/circulation-rules",
        { method: editingRule ? "PATCH" : "POST", body: JSON.stringify({ ...ruleForm }) }
      );
      setRuleModalOpen(false);
      setRuleDone(`${editingRule ? "Saved" : "Added"} the ${statusLabel(ruleForm.memberType).toLowerCase()} rule.`);
      await reloadRules();
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : "The rule wasn’t saved. Try again.");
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
    setRuleDone(null);
    try {
      await apiJson(`/api/circulation-rules/${encodeURIComponent(memberType)}`, { method: "DELETE" });
      setRuleDone(`Deleted the ${statusLabel(memberType).toLowerCase()} rule.`);
      await reloadRules();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The rule wasn’t deleted. Try again.");
    }
  }

  const ruleNumber = (key: keyof typeof emptyRuleForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRuleForm((f) => ({ ...f, [key]: e.target.value === "" ? ("" as unknown as number) : Number(e.target.value) }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="System settings"
        subtitle="Borrowing rules for each account type, and library-wide limits and reminders."
      />

      <Card
        title="Borrowing rules by account type"
        action={
          typesWithoutRule.length > 0 && !rulesLoading ? (
            <Button variant="primary" onClick={openCreateRule}>
              Add a rule
            </Button>
          ) : undefined
        }
      >
        {actionError && <ErrorState message={actionError} />}
        {ruleDone && (
          <p role="status" className="mb-3 text-sm font-semibold">
            {ruleDone}
          </p>
        )}
        <Table
          caption="Borrowing rules by account type"
          columns={["Account type", "Days to borrow", "Days per extension", "Extensions", "Most books at once", "Fine per day", { label: "Actions", hideLabel: true }]}
          loading={rulesLoading}
          error={rulesError}
          onRetry={reloadRules}
          isEmpty={rules.length === 0}
          empty={{ title: "No rules yet", body: "Every account type uses the general rules below. Add a rule to set limits and fines for one type." }}
        >
          {rules.map((rule) => {
            const label = statusLabel(rule.memberType);
            return (
              <tr key={rule.memberType}>
                <td className="font-semibold">{label}</td>
                <td className="tabular-nums">{rule.loanDays}</td>
                <td className="tabular-nums">{rule.renewalDays}</td>
                <td className="tabular-nums">{rule.maxRenewals}</td>
                <td className="tabular-nums">{rule.maxLoans}</td>
                <td className="tabular-nums">₱{rule.finePerDay.toFixed(2)}</td>
                <td>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" onClick={() => openEditRule(rule)} aria-label={`Edit the ${label.toLowerCase()} rule`}>
                      Edit
                    </Button>
                    <Button variant="danger" onClick={() => deleteRule(rule.memberType)} aria-label={`Delete the ${label.toLowerCase()} rule`}>
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
        {!rulesLoading && typesWithoutRule.length > 0 && rules.length > 0 && (
          <p className="text-muted mt-3 text-sm">
            No rule yet for {typesWithoutRule.map((t) => statusLabel(t).toLowerCase()).join(", ")}: they use the general rules below.
          </p>
        )}
      </Card>

      <Card title="General rules">
        {error && <ErrorState message={error} onRetry={reload} />}
        <form onSubmit={onSubmit} noValidate>
          <fieldset disabled={!formReady || busy} className="space-y-6" aria-busy={loading || undefined}>
            {FIELDS.map((group) => (
              <div key={group.heading}>
                <h3 className="mb-3 text-sm font-semibold">{group.heading}</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {group.items.map((f) => (
                    <FormField key={f.key} label={SETTING_LABELS[f.key]} hint={f.hint} error={fieldErrors[f.key]}>
                      {f.key === "loan_period_options" ? (
                        <input
                          id={f.key}
                          className="field"
                          inputMode="numeric"
                          placeholder="7, 14, 21, 30"
                          value={form[f.key]}
                          onChange={(e) => setField(f.key, e.target.value)}
                        />
                      ) : (
                        <input
                          id={f.key}
                          className="field"
                          type="number"
                          inputMode="numeric"
                          min={f.min}
                          max={f.max}
                          step={1}
                          value={form[f.key]}
                          onChange={(e) => setField(f.key, e.target.value)}
                        />
                      )}
                    </FormField>
                  ))}
                </div>
              </div>
            ))}
          </fieldset>

          <div className="mt-6 flex flex-col gap-3 border-t border-[var(--line)] pt-4 sm:flex-row sm:items-center sm:justify-end">
            <div className="text-sm sm:mr-auto" aria-live="polite">
              {formError ? (
                <ErrorState message={formError} />
              ) : success ? (
                <p className="font-semibold">Settings saved. They apply within a minute.</p>
              ) : !formReady ? (
                <p className="text-muted">Loading the current settings…</p>
              ) : dirty ? (
                <p className="text-muted">You have unsaved changes.</p>
              ) : null}
            </div>
            {dirty && formReady && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setForm(saved);
                  setFieldErrors({});
                  setFormError(null);
                }}
              >
                Undo changes
              </Button>
            )}
            <Button type="submit" variant="primary" busy={busy} busyLabel="Saving…" disabled={!formReady || !dirty}>
              Save settings
            </Button>
          </div>
        </form>
      </Card>

      <Modal
        open={ruleModalOpen}
        title={editingRule ? `Edit the ${statusLabel(editingRule.memberType).toLowerCase()} rule` : "Add a borrowing rule"}
        onClose={() => setRuleModalOpen(false)}
      >
        <form onSubmit={saveRule} className="space-y-3">
          {ruleError && <ErrorState message={ruleError} />}
          {!editingRule && (
            <FormField label="Account type" required>
              <select
                id="memberType"
                className="field"
                value={ruleForm.memberType}
                onChange={(e) => setRuleForm((f) => ({ ...f, memberType: e.target.value as MemberType }))}
              >
                {typesWithoutRule.map((t) => (
                  <option key={t} value={t}>
                    {statusLabel(t)}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Days to borrow" required>
              <input id="loanDays" type="number" min={1} max={365} className="field" required value={ruleForm.loanDays} onChange={ruleNumber("loanDays")} />
            </FormField>
            <FormField label="Days per extension" required>
              <input id="renewalDays" type="number" min={1} max={60} className="field" required value={ruleForm.renewalDays} onChange={ruleNumber("renewalDays")} />
            </FormField>
            <FormField label="Extensions allowed" hint="0 means no extensions." required>
              <input id="maxRenewals" type="number" min={0} max={10} className="field" required value={ruleForm.maxRenewals} onChange={ruleNumber("maxRenewals")} />
            </FormField>
            <FormField label="Most books at once" required>
              <input id="maxLoans" type="number" min={1} max={20} className="field" required value={ruleForm.maxLoans} onChange={ruleNumber("maxLoans")} />
            </FormField>
            <FormField label="Fine per day late (₱)" required>
              <input id="finePerDay" type="number" min={0} max={100} step={0.01} className="field" required value={ruleForm.finePerDay} onChange={ruleNumber("finePerDay")} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setRuleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" busy={ruleBusy} busyLabel="Saving…">
              {editingRule ? "Save rule" : "Add rule"}
            </Button>
          </div>
        </form>
      </Modal>
      {dialogs.element}
    </div>
  );
}
