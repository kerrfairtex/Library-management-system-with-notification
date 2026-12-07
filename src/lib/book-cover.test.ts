import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  COVER_MAX_BYTES,
  coverPath,
  coverPathFromUrl,
  coverProblem,
  sniffCoverType,
} from "./book-cover.ts";
import { fitWithin } from "./shrink-picture.ts";

const ROOT = process.env.TRAC_PROJECT_ROOT ?? process.cwd();
// run-tests.mjs rewrites quoted "*.ts" to ".js"; map back (see deploy-readiness.test.ts).
const read = (rel: string) => readFileSync(join(ROOT, rel.replace(/\.js$/, ".ts")), "utf8");

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);

test("picture type comes from the file's bytes", () => {
  assert.equal(sniffCoverType(JPEG)?.ext, "jpg");
  assert.equal(sniffCoverType(PNG)?.ext, "png");
  assert.equal(sniffCoverType(WEBP)?.ext, "webp");
  assert.equal(sniffCoverType(new TextEncoder().encode("<svg onload=alert(1)>")), null, "SVG is refused");
  assert.equal(sniffCoverType(new TextEncoder().encode("GIF89a")), null);
});

test("empty, too big and non-picture files get plain messages", () => {
  assert.match(coverProblem(new Uint8Array()) ?? "", /Choose a picture/);
  const big = new Uint8Array(COVER_MAX_BYTES + 1);
  big.set(JPEG);
  assert.match(coverProblem(big) ?? "", /too big/);
  assert.match(coverProblem(new TextEncoder().encode("hello")) ?? "", /JPG, PNG or WebP/);
  assert.equal(coverProblem(JPEG), null);
});

test("each upload gets a new file name, and old files are found from their address", () => {
  const path = coverPath("3f2a-11", "jpg", 1700000000000);
  assert.equal(path, "3f2a-11/1700000000000.jpg");
  const url = `https://abc.supabase.co/storage/v1/object/public/book-covers/${path}`;
  assert.equal(coverPathFromUrl(url), path);
  assert.equal(coverPathFromUrl(`${url}?v=2`), path);
  assert.equal(coverPathFromUrl("https://covers.openlibrary.org/b/id/1-M.jpg"), null, "not ours: left alone");
  assert.equal(coverPathFromUrl("https://abc.supabase.co/storage/v1/object/public/book-covers/../x/1.jpg"), null);
  assert.equal(coverPathFromUrl(null), null);
});

test("phone photos are shrunk to at most 900 px, small pictures are kept", () => {
  assert.deepEqual(fitWithin(3000, 4000), { width: 675, height: 900 });
  assert.deepEqual(fitWithin(400, 600), { width: 400, height: 600 });
});

test("only librarians and admins can change a book picture", () => {
  const route = read("src/app/api/books/[id]/cover/route.ts");
  assert.equal((route.match(/requireCapability\("books\.write"/g) ?? []).length, 2, "POST and DELETE");
});

test("the migration adds the column and a public 2 MB picture bucket, guarded", () => {
  const sql = read("supabase/migrations/20261211_book_covers.sql");
  assert.match(sql, /add column if not exists cover_url text/);
  assert.match(sql, /'book-covers', 'book-covers', true, 2097152/);
  assert.match(sql, /do not look like TRAC tables/);
});

test("book pages pass the uploaded picture to BookCover", () => {
  for (const rel of ["src/app/catalog/page.tsx", "src/app/catalog/[id]/page.tsx", "src/app/(desk)/books/page.tsx"]) {
    assert.match(read(rel), /<BookCover[^>]*src=\{/, rel);
  }
});

test("the 3D bookshelf gets uploaded pictures from the live book feed", () => {
  assert.match(read("src/app/api/shelf-availability/route.ts"), /cover_url: b\.coverUrl/);
  const shelf = read("src/app/shelf/ProgressLibrary.tsx");
  assert.match(shelf, /book\.coverImage = live\.cover_url/, "kept for a shelf built later");
  assert.match(shelf, /engineRef\.current\?\.setCover\(index, live\.cover_url\)/, "and put on a shelf already built");
  assert.match(read("src/app/shelf/ShelfEngine.ts"), /setCrossOrigin\("anonymous"\)/, "WebGL needs CORS for Storage pictures");
  assert.match(read("next.config.ts"), /img-src 'self' data: blob: https:\/\/\*\.supabase\.co/, "shelf CSP allows Storage pictures");
});
