export const siteConfig = {
  title: "TRAC Library — 3D Bookshelf",
  applicationName: "TRAC Library",
  description:
    "Browse the TRAC Library collection on a tactile 3D bookshelf. Pull a book forward to see details and request to borrow it.",
  wordmark: "TRAC LIBRARY",
  collectionName: "INTERACTIVE 3D BOOKSHELF",
  /** Header lockup, sentence case (the uppercase wordmark is for covers). */
  headerName: "TRAC Library",
  headerTagline: "Tawi-Tawi Regional Agricultural College",
  editionEyebrow: "LIBRARY EDITION",
  coverImprint: "TRAC LIBRARY",
  coverTagline: "SMARTCAMP-K12",
  spineMark: "TL",
  bookLinkLabel: "Request to Borrow",
  socialImageAlt:
    "TRAC Library interactive 3D bookshelf, with procedural hardcovers and one book pulled forward on a walnut shelf.",
  independentNote:
    "TRAC Library · Tawi-Tawi Regional Agricultural College, Bongao, Tawi-Tawi · SMARTCAMP-K12.",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://library.trac.edu.ph",
} as const;

/** Borrow link on this same site: the shelf is part of the desk app. */
export function borrowUrl(isbn: string): string {
  return `/borrow?isbn=${encodeURIComponent(isbn)}`;
}
