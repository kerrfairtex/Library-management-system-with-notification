/**
 * Book pictures (covers): checks on an uploaded file and where it is kept.
 * Pure, so the rules are tested without Storage. The files live in the
 * public Supabase Storage bucket "book-covers" (supabase/migrations/
 * 20261211_book_covers.sql); books.cover_url holds the public address.
 */

export const COVER_BUCKET = "book-covers";
/** The browser shrinks photos first, so a real cover is far smaller. */
export const COVER_MAX_BYTES = 2 * 1024 * 1024;

export type CoverType = { mime: "image/jpeg" | "image/png" | "image/webp"; ext: "jpg" | "png" | "webp" };

/**
 * The picture type from the file's first bytes, not from its name or the
 * browser's claim, so a renamed non-image file is refused.
 */
export function sniffCoverType(bytes: Uint8Array): CoverType | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 // WEBP
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

/** A plain-English problem with the file, or null when it can be saved. */
export function coverProblem(bytes: Uint8Array): string | null {
  if (bytes.length === 0) return "Choose a picture first.";
  if (bytes.length > COVER_MAX_BYTES) return "The picture is too big. Use a picture smaller than 2 MB.";
  if (!sniffCoverType(bytes)) return "Use a JPG, PNG or WebP picture.";
  return null;
}

/** A new name for every upload, so browsers never show an old cached picture. */
export function coverPath(bookId: string, ext: CoverType["ext"], now = Date.now()): string {
  return `${bookId}/${now}.${ext}`;
}

/**
 * The file's path inside the bucket, read back from a saved public address,
 * so the old file can be removed. Null for any address that isn't one of ours
 * (for example an Open Library link), which is then left alone.
 */
export function coverPathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${COVER_BUCKET}/`;
  const at = url.indexOf(marker);
  if (at === -1) return null;
  const path = decodeURIComponent(url.slice(at + marker.length).split(/[?#]/)[0]);
  return /^[0-9a-zA-Z-]+\/\d+\.(jpg|png|webp)$/.test(path) ? path : null;
}

/** Shown until 20261211_book_covers.sql has run on the database. */
export const COVER_NOT_SET_UP =
  "Book pictures aren’t set up yet. Ask the admin to run the book pictures database update.";
