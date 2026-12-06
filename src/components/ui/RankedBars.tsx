import { formatStatValue, rankedRows, type RankedInput } from "@/lib/stat-figures";

/**
 * Ranked bar list: one row per part, largest first, a name, one number and a
 * thin bar in the one data colour. Every value is printed, so the list is its
 * own table view; the share of the total is in the tooltip and read aloud.
 */
export function RankedBars({
  rows,
  caption,
  scale = "total",
  unit,
}: {
  rows: RankedInput[];
  /** Read by screen readers before the list, e.g. "Accounts by role". */
  caption: string;
  scale?: "total" | "max";
  /** Word after the share, e.g. "of accounts". */
  unit?: string;
}) {
  const ranked = rankedRows(rows, scale);
  return (
    <ul className="space-y-3" aria-label={caption}>
      {ranked.map((r) => {
        const shareText = `${r.share}%${unit ? ` ${unit}` : ""}`;
        return (
          <li key={r.key} title={`${r.label}: ${formatStatValue(r.value)} (${shareText})`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-semibold">{r.label}</span>
              <span className="shrink-0 tabular-nums">
                {formatStatValue(r.value)}
                <span className="sr-only"> ({shareText})</span>
              </span>
            </div>
            <div className="bar-track mt-1" aria-hidden="true">
              {r.value > 0 && <span className="bar-fill" style={{ width: `max(${r.width}%, 4px)` }} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** One thin bar for a table cell, scaled against `max`. The number sits in its own cell. */
export function InlineBar({ value, max }: { value: number; max: number }) {
  const width = max > 0 && value > 0 ? Math.round((value / max) * 1000) / 10 : 0;
  return (
    <div className="bar-track w-full min-w-16" aria-hidden="true">
      {width > 0 && <span className="bar-fill" style={{ width: `max(${width}%, 4px)` }} />}
    </div>
  );
}
