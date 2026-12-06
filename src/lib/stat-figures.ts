/**
 * Numbers for stat tiles and bar lists. Pure (no React), so it is tested
 * directly. Follows the data-viz rules used across the desk:
 *  - a stat value is plain text ink; a status is a word plus an icon, never
 *    colour alone;
 *  - counts read "1,284" and shorten from 10,000 ("12.9K");
 *  - bars are ranked largest first and one number sits beside each bar.
 */

export type StatTone = "danger" | "warn" | "ok";

/** Status word shown with the icon when a tile has a tone and no own word. */
const DEFAULT_STATUS: Record<StatTone, string> = {
  danger: "Needs action",
  warn: "Check",
  ok: "Ready",
};

export function statStatus(tone: StatTone | undefined, word?: string): { tone: StatTone; word: string } | null {
  if (!tone) return null;
  const text = word?.trim();
  return { tone, word: text ? text : DEFAULT_STATUS[tone] };
}

/** "7", "1,284", "12.9K", "1.2M"; a missing number shows as "—". */
export function formatStatValue(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs < 10_000) return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const [div, unit] = abs >= 1_000_000_000 ? [1e9, "B"] : abs >= 1_000_000 ? [1e6, "M"] : [1e3, "K"];
  const short = (value / div).toFixed(abs / div >= 100 ? 0 : 1).replace(/\.0$/, "");
  return `${short}${unit}`;
}

export type RankedInput = { key: string; label: string; value: number };
export type RankedRow = RankedInput & { width: number; share: number };

/**
 * Rows largest first (ties keep their given order), each with a bar width in
 * percent. `scale: "total"` draws each bar as its share of the whole (parts
 * of one total, e.g. accounts by role); `scale: "max"` makes the largest bar
 * full width (a top-5 list with no meaningful whole). `share` is always the
 * percent of the total, for the tooltip and screen readers.
 */
export function rankedRows(rows: RankedInput[], scale: "total" | "max" = "total"): RankedRow[] {
  const clean = rows.map((r) => ({ ...r, value: Number.isFinite(r.value) && r.value > 0 ? r.value : 0 }));
  const total = clean.reduce((s, r) => s + r.value, 0);
  const max = clean.reduce((m, r) => Math.max(m, r.value), 0);
  const base = scale === "max" ? max : total;
  return clean
    .map((r, i) => ({ r, i }))
    .sort((a, b) => b.r.value - a.r.value || a.i - b.i)
    .map(({ r }) => ({
      ...r,
      width: base ? Math.round((r.value / base) * 1000) / 10 : 0,
      share: total ? Math.round((r.value / total) * 100) : 0,
    }));
}
