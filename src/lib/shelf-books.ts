/**
 * Books for the 3D bookshelf, built from the live book list.
 *
 * The shelf has 30 hand-designed books (src/app/shelf/catalog.ts). Every
 * other book in the library gets a generated design: colour, pattern, height
 * and thickness are picked from its id, so a book looks the same on every
 * visit. Pure, so it is tested without WebGL.
 */

export const BOOK_MOTIFS = [
  "lattice",
  "corrosion",
  "efficiency",
  "network",
  "boom",
  "organization",
  "schematic",
  "flight",
  "circuit",
  "orbit",
  "branches",
  "wave",
  "runner",
  "gather",
  "maze",
  "fracture",
  "continuum",
  "windows",
  "steps",
] as const;

export type BookMotif = (typeof BOOK_MOTIFS)[number];

export type CatalogBook = {
  id: string;
  title: string;
  shortTitle: string;
  author: string;
  description: string;
  quote: string;
  quoteBy: string;
  format: string;
  /** Static fallback; ProgressLibrary refreshes from /api/shelf-availability. */
  availability: string;
  url: string;
  cover: string;
  accent: string;
  ink: string;
  motif: BookMotif;
  height: number;
  thickness: number;
  /** Live copy counts, refreshed client-side. */
  totalCopies?: number;
  availableCopies?: number;
  isbn?: string;
  /** Optional local front-cover art under public/books/<id>/. */
  coverImage?: string;
  linkLabel?: string;
  living?: boolean;
};

/** One book from GET /api/shelf-availability. */
export type ShelfFeedBook = {
  id: string;
  isbn: string;
  title: string;
  author: string;
  genre?: string | null;
  category?: string | null;
  published_year?: number | null;
  available_copies: number;
  total_copies: number;
  cover_url?: string | null;
};

/**
 * Each book on the shelf is a 3D object with its own drawn cover, so a very
 * large list would make phones slow. The newest books past this are left off
 * the shelf (they are still in the book search).
 */
export const SHELF_MAX_BOOKS = 80;

/** A small stable hash (FNV-1a), so the same id always gets the same design. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Up to 28 characters, cut at a word, like the hand-made spines. */
export function shortTitleOf(title: string, max = 28): string {
  const clean = title.trim().replace(/\s+/g, " ");
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > 8 ? cut.slice(0, space) : clean.slice(0, max)).trim();
}

export function availabilityText(available: number, total: number): string {
  return available > 0 ? `${available} of ${total} available` : "All copies borrowed";
}

/** Only https pictures (our public Storage bucket) go on a cover. */
function safeCover(url: string | null | undefined): string | undefined {
  return url && /^https:\/\//.test(url) ? url : undefined;
}

/** A generated shelf book for a library book with no hand-made design. */
export function generatedShelfBook(live: ShelfFeedBook): CatalogBook {
  const h = hash(live.id);
  const hue = h % 360;
  const year = live.published_year ? String(live.published_year) : "";
  const category = live.category?.trim() || "General";
  return {
    id: `book-${live.id}`,
    title: live.title,
    shortTitle: shortTitleOf(live.title),
    author: live.author,
    description: `${live.title} by ${live.author}${year ? `, published ${year}` : ""}. Held in the TRAC Library collection under ${category}.`,
    quote: "",
    quoteBy: "",
    format: ["Print", year, live.isbn ? `ISBN ${live.isbn}` : ""].filter(Boolean).join(" \u00b7 "),
    availability: availabilityText(live.available_copies, live.total_copies),
    url: `/borrow?isbn=${encodeURIComponent(live.isbn)}`,
    cover: hslToHex(hue, 0.45, 0.26),
    accent: hslToHex((hue + 150) % 360, 0.55, 0.62),
    ink: "#f7f3ea",
    motif: BOOK_MOTIFS[(h >>> 9) % BOOK_MOTIFS.length],
    height: Math.round((1.85 + ((h >>> 3) % 50) / 100) * 100) / 100,
    thickness: Math.round((0.19 + ((h >>> 13) % 16) / 100) * 100) / 100,
    totalCopies: live.total_copies,
    availableCopies: live.available_copies,
    isbn: live.isbn,
    coverImage: safeCover(live.cover_url),
  };
}

/**
 * The shelf for this visit. Newly added books come first (newest first, as
 * the feed sends them), each with a generated design, then the hand-made
 * books in their designed colour order. Hand-made books whose title was
 * removed from the library are left off. Live copy counts and uploaded
 * pictures are applied to all. At most SHELF_MAX_BOOKS books.
 */
export function buildShelf(designed: readonly CatalogBook[], feed: readonly ShelfFeedBook[]): CatalogBook[] {
  const designedIsbns = new Set(designed.map((b) => b.isbn).filter(Boolean));
  const liveByIsbn = new Map<string, ShelfFeedBook>();
  const added: ShelfFeedBook[] = [];
  const seen = new Set<string>();
  for (const live of feed) {
    if (!live?.id || seen.has(live.id)) continue;
    seen.add(live.id);
    if (live.isbn && designedIsbns.has(live.isbn) && !liveByIsbn.has(live.isbn)) liveByIsbn.set(live.isbn, live);
    else added.push(live);
  }

  const kept: CatalogBook[] = designed.flatMap((made) => {
    const live = made.isbn ? liveByIsbn.get(made.isbn) : undefined;
    if (!live) return [];
    return [{
      ...made,
      totalCopies: live.total_copies,
      availableCopies: live.available_copies,
      availability: availabilityText(live.available_copies, live.total_copies),
      coverImage: safeCover(live.cover_url) ?? made.coverImage,
    }];
  });
  const room = Math.max(0, SHELF_MAX_BOOKS - kept.length);
  return [...added.slice(0, room).map(generatedShelfBook), ...kept].slice(0, SHELF_MAX_BOOKS);
}
