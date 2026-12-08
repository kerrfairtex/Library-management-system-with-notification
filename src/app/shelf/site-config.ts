export const siteConfig = {
  title: "TRAC Library — 3D Bookshelf",
  applicationName: "TRAC Library",
  description:
    "Look at TRAC Library books on a 3D bookshelf. Pull a book forward to see more, and ask to borrow it.",
  wordmark: "TRAC LIBRARY",
  collectionName: "INTERACTIVE 3D BOOKSHELF",
  /** Header lockup, sentence case (the uppercase wordmark is for covers). */
  headerName: "TRAC Library",
  headerTagline: "Tawi-Tawi Regional Agricultural College",
  editionEyebrow: "LIBRARY BOOK",
  coverImprint: "TRAC LIBRARY",
  coverTagline: "SMARTCAMP-K12",
  spineMark: "TL",
  bookLinkLabel: "Request to borrow",
  socialImageAlt:
    "TRAC Library 3D bookshelf: colourful books on a wooden shelf, with one book pulled forward.",
  independentNote:
    "TRAC Library · Tawi-Tawi Regional Agricultural College, Bongao, Tawi-Tawi · SMARTCAMP-K12.",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://library.trac.edu.ph",
} as const;

/** Borrow link on this same site: the shelf is part of the desk app. */
export function borrowUrl(isbn: string): string {
  return `/borrow?isbn=${encodeURIComponent(isbn)}`;
}
