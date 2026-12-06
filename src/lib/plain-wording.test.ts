import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

/** Code with comments removed, so only text that can reach a screen is checked. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** Quoted strings and JSX text: what a person can read on a page. */
function visibleText(source: string): string[] {
  const code = withoutComments(source);
  const quoted = [...code.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]);
  // `<Type>(...)` generics also sit between > and <; a span holding ; or = is code.
  const jsx = [...code.matchAll(/>([^<>{}]+)</g)].map((m) => m[1]).filter((t) => !/[;=]/.test(t));
  return [...quoted, ...jsx];
}

test("pages and messages say 'borrower', never 'patron' or 'term loan'", () => {
  const found: string[] = [];
  for (const dir of ["src/app", "src/components"]) {
    for (const file of sourceFiles(join(ROOT, dir))) {
      for (const text of visibleText(readFileSync(file, "utf8"))) {
        if (/\bpatrons?\b|\bterm[ -]loans?\b/i.test(text)) {
          found.push(`${relative(ROOT, file)}: ${text.trim()}`);
        }
      }
    }
  }
  assert.deepEqual(found, [], "use plain words: borrower / borrowed book");
});

test("the user guide says 'borrower', never 'patron' or 'term loan'", () => {
  const guide = readFileSync(join(ROOT, "docs/USER_GUIDE.md"), "utf8");
  assert.doesNotMatch(guide, /\bpatrons?\b|\bterm[ -]loans?\b/i);
});
