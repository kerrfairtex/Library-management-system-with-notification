import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BOOK_MOTIFS,
  SHELF_MAX_BOOKS,
  buildShelf,
  generatedShelfBook,
  shortTitleOf,
  type CatalogBook,
  type ShelfFeedBook,
} from "./shelf-books.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
// run-tests.mjs rewrites quoted "*.ts" to ".js"; map back (see deploy-readiness.test.ts).
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

const designed = (isbn: string, title = isbn): CatalogBook => ({
  id: `made-${isbn}`, title, shortTitle: title, author: "A", description: "", quote: "", quoteBy: "",
  format: "", availability: "old", url: "", cover: "#602424", accent: "#d37069", ink: "#f7f3ea",
  motif: "lattice", height: 2, thickness: 0.3, isbn,
});
const live = (id: string, isbn: string, extra: Partial<ShelfFeedBook> = {}): ShelfFeedBook => ({
  id, isbn, title: `Title ${id}`, author: "B", available_copies: 1, total_copies: 2, ...extra,
});

test("new books join the shelf first, then hand-made books in their own order", () => {
  const shelf = buildShelf(
    [designed("D1"), designed("D2"), designed("GONE")],
    [live("n2", "NEW-2"), live("x2", "D2"), live("n1", "NEW-1"), live("x1", "D1", { available_copies: 0 })],
  );
  assert.deepEqual(shelf.map((b) => b.isbn), ["NEW-2", "NEW-1", "D1", "D2"], "removed titles are left off");
  assert.equal(shelf[2].availability, "All copies borrowed", "live counts win over the old snapshot");
  assert.equal(shelf[2].id, "made-D1", "hand-made design kept");
});

test("a new book gets a steady, valid design with its own borrow link", () => {
  const a = generatedShelfBook(live("3f2a", "978-1", { published_year: 2021, category: "Science", cover_url: "https://x.supabase.co/c.jpg" }));
  assert.deepEqual(a, generatedShelfBook(live("3f2a", "978-1", { published_year: 2021, category: "Science", cover_url: "https://x.supabase.co/c.jpg" })), "same id, same design");
  assert.match(a.cover, /^#[0-9a-f]{6}$/);
  assert.match(a.accent, /^#[0-9a-f]{6}$/);
  assert.ok(BOOK_MOTIFS.includes(a.motif));
  assert.ok(a.height >= 1.85 && a.height <= 2.35, String(a.height));
  assert.ok(a.thickness >= 0.19 && a.thickness <= 0.35, String(a.thickness));
  assert.equal(a.url, "/borrow?isbn=978-1");
  assert.equal(a.coverImage, "https://x.supabase.co/c.jpg");
  assert.match(a.description, /published 2021.*Science section/);
  assert.equal(generatedShelfBook(live("z", "1", { cover_url: "javascript:alert(1)" })).coverImage, undefined, "only https pictures");
});

test("uploaded pictures replace the drawn cover on hand-made books too", () => {
  const [b] = buildShelf([designed("D1")], [live("x", "D1", { cover_url: "https://x.supabase.co/p.jpg" })]);
  assert.equal(b.coverImage, "https://x.supabase.co/p.jpg");
});

test("the shelf stays a size phones can handle, keeping every hand-made book", () => {
  const made = Array.from({ length: 30 }, (_, i) => designed(`D${i}`));
  const feed = [
    ...Array.from({ length: 200 }, (_, i) => live(`n${i}`, `N${i}`)),
    ...made.map((m, i) => live(`d${i}`, m.isbn!)),
  ];
  const shelf = buildShelf(made, feed);
  assert.equal(shelf.length, SHELF_MAX_BOOKS);
  assert.equal(shelf.filter((b) => b.id.startsWith("made-")).length, 30);
  assert.equal(shelf[0].isbn, "N0", "the newest books are the ones shown");
});

test("short titles cut at a word", () => {
  assert.equal(shortTitleOf("21st Century Literature from the Philippines and the World"), "21st Century Literature from");
  assert.equal(shortTitleOf("Short"), "Short");
});

test("the shelf waits for the live list and sends year and category", () => {
  const shelf = read("src/app/shelf/ProgressLibrary.tsx");
  assert.match(shelf, /buildShelf\(catalog, data\)/);
  assert.match(shelf, /if \(!booksLoaded \|\| !canvasRef\.current\) return;/);
  assert.match(shelf, /setTimeout\(\(\) => done\(null\), 4000\)/, "falls back to the built-in list");
  const feed = read("src/app/api/shelf-availability/route.ts");
  assert.match(feed, /published_year: b\.publishedYear/);
  assert.match(feed, /category: b\.category/);
});
