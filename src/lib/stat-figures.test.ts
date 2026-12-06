import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { formatStatValue, rankedRows, statStatus } from "./stat-figures.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

test("stat values read 1,284 and shorten from 10,000", () => {
  assert.equal(formatStatValue(0), "0");
  assert.equal(formatStatValue(7), "7");
  assert.equal(formatStatValue(1284), "1,284");
  assert.equal(formatStatValue(9999), "9,999");
  assert.equal(formatStatValue(12_900), "12.9K");
  assert.equal(formatStatValue(10_000), "10K");
  assert.equal(formatStatValue(250_000), "250K");
  assert.equal(formatStatValue(4_200_000), "4.2M");
  assert.equal(formatStatValue(Number.NaN), "—", "a missing number never shows as NaN");
});

test("a status always has a word, never colour alone", () => {
  assert.equal(statStatus(undefined), null);
  assert.deepEqual(statStatus("danger"), { tone: "danger", word: "Needs action" });
  assert.deepEqual(statStatus("warn", "Unpaid"), { tone: "warn", word: "Unpaid" });
  assert.deepEqual(statStatus("ok", "  "), { tone: "ok", word: "Ready" });
});

test("bars are ranked largest first; ties keep their order", () => {
  const rows = rankedRows([
    { key: "a", label: "A", value: 2 },
    { key: "b", label: "B", value: 6 },
    { key: "c", label: "C", value: 2 },
  ]);
  assert.deepEqual(rows.map((r) => r.key), ["b", "a", "c"]);
  assert.deepEqual(rows.map((r) => r.share), [60, 20, 20]);
  assert.deepEqual(rows.map((r) => r.width), [60, 20, 20], "scale total: width is the share of the whole");
});

test("scale max makes the largest bar full width", () => {
  const rows = rankedRows([{ key: "a", label: "A", value: 3 }, { key: "b", label: "B", value: 12 }], "max");
  assert.deepEqual(rows.map((r) => [r.key, r.width]), [["b", 100], ["a", 25]]);
});

test("empty or bad values draw no bar and never divide by zero", () => {
  const rows = rankedRows([{ key: "a", label: "A", value: 0 }, { key: "b", label: "B", value: Number.NaN }]);
  assert.deepEqual(rows.map((r) => [r.width, r.share, r.value]), [[0, 0, 0], [0, 0, 0]]);
});

test("stat values use the body sans, not the display serif, and plain text ink", () => {
  const card = read("src/components/ui/StatCard.tsx");
  assert.doesNotMatch(card, /className=\{?[`"][^`"]*\bdisplay\b/, "no display (serif) face on figures");
  assert.doesNotMatch(card, /text-\[var\(--(danger|warn)\)\]/, "the value is never coloured by status");
  assert.match(card, /statStatus\(/, "a tone renders a status word");
  const css = read("src/app/globals.css");
  assert.match(css, /--data-1:\s*#0f7f5a/i, "bars use the validated data colour");
});
