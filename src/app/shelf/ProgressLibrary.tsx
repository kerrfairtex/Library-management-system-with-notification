"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { catalog } from "./catalog";
import { buildShelf, type CatalogBook, type ShelfFeedBook } from "@/lib/shelf-books";
import type { ShelfMode } from "./ShelfEngine";
import { siteConfig } from "./site-config";
import { ShelfHeader } from "./ShelfHeader";

function ArrowIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <span aria-hidden="true" className={`arrow-icon arrow-icon--${direction}`}>
      <span />
    </span>
  );
}

// The shelf is part of the desk app, so its links stay on this site. (An
// old NEXT_PUBLIC_LIBRARY_ORIGIN pointed Vercel visitors at the Render copy.)
const libraryOrigin = "";

export function ProgressLibrary() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<import("./ShelfEngine").ShelfEngine | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [mode, setMode] = useState<ShelfMode>("browse");
  const [ready, setReady] = useState(false);
  // The books on the shelf: the live book list once it arrives (new books
  // included), or the built-in list if the library can't be reached.
  const [books, setBooks] = useState<CatalogBook[]>(catalog);
  const [booksLoaded, setBooksLoaded] = useState(false);

  const activeBook = books[activeIndex] ?? books[0];
  const selectedBook = useMemo(
    () => (selectedIndex === null ? null : books[selectedIndex] ?? null),
    [selectedIndex, books],
  );
  const isFocused = mode !== "browse";

  /* The details copy is one scroll box reused for every book: start each
   * book at the top, or the title opens scrolled up under the
   * "Back to shelf / 01 — 30" row. */
  const detailsCopyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (detailsCopyRef.current) detailsCopyRef.current.scrollTop = 0;
  }, [selectedIndex]);

  /* Live book list: every book in the library, with copy counts and
   * uploaded pictures. The 3D shelf is built once it arrives. If the library
   * can't be reached within a few seconds, the built-in list is used. */
  useEffect(() => {
    let cancelled = false;
    const done = (next: CatalogBook[] | null) => {
      if (cancelled) return;
      cancelled = true;
      if (next && next.length > 0) setBooks(next);
      setBooksLoaded(true);
    };
    const timer = window.setTimeout(() => done(null), 4000);
    fetch("/api/shelf-availability", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ShelfFeedBook[] | null) => done(Array.isArray(data) ? buildShelf(catalog, data) : null))
      .catch(() => done(null));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let engine: import("./ShelfEngine").ShelfEngine | null = null;

    async function start() {
      if (!booksLoaded || !canvasRef.current) return;
      const [{ ShelfEngine }] = await Promise.all([
        import("./ShelfEngine"),
        document.fonts.ready,
      ]);
      if (cancelled || !canvasRef.current) return;

      engine = new ShelfEngine(canvasRef.current, books, {
        onActiveIndex: setActiveIndex,
        onMode: (nextMode, index) => {
          setMode(nextMode);
          setSelectedIndex(index);
        },
        onReady: () => setReady(true),
      });
      engineRef.current = engine;
    }

    void start();
    return () => {
      cancelled = true;
      engine?.dispose();
      engineRef.current = null;
    };
  }, [booksLoaded, books]);

  return (
    <main
      className={`press-experience ${ready ? "is-ready" : ""} ${
        isFocused ? "is-focused" : "is-browsing"
      }`}
    >
      <canvas
        ref={canvasRef}
        className="shelf-canvas"
        data-testid="shelf-canvas"
        // Keyboard-operable 3D widget: "application" passes arrow keys to it.
        // eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role
        role="application"
        tabIndex={0}
        aria-label={`Interactive three-dimensional shelf of ${books.length} books. Drag or use the arrow keys to browse. Press Enter to see the chosen book.`}
      />

      <ShelfHeader
        logoSrc="/branding/seal-192.png"
        collegeLogoSrc="/brand/trac-logo-192.png"
        signInHref={`${libraryOrigin}/login`}
        signUpHref={`${libraryOrigin}/request-account`}
        deskHref={`${libraryOrigin}/`}
        signOutAction={`${libraryOrigin}/api/auth/logout`}
      />

      <section
        className="browse-caption"
        aria-hidden={isFocused}
        data-testid="browse-caption"
      >
        <p className="eyebrow">
          <span>{String(activeIndex + 1).padStart(2, "0")}</span>
          <span className="eyebrow__line" />
          <span>{String(books.length).padStart(2, "0")}</span>
        </p>
        <h1>{activeBook.shortTitle}</h1>
        <p className="browse-caption__author">{activeBook.author}</p>
        <button
          type="button"
          className="inspect-button"
          data-testid="inspect-active"
          disabled={isFocused}
          onClick={() => engineRef.current?.focusBook(activeIndex)}
          aria-label={`See ${activeBook.title}`}
        >
          <span>See this book</span>
          <span aria-hidden="true">↗</span>
        </button>
      </section>

      <button
        type="button"
        className="shelf-arrow shelf-arrow--left"
        data-testid="browse-previous"
        aria-label="Previous book"
        disabled={isFocused || activeIndex === 0}
        onClick={() => engineRef.current?.browseBy(-1)}
      >
        <ArrowIcon direction="left" />
      </button>
      <button
        type="button"
        className="shelf-arrow shelf-arrow--right"
        data-testid="browse-next"
        aria-label="Next book"
        disabled={isFocused || activeIndex === books.length - 1}
        onClick={() => engineRef.current?.browseBy(1)}
      >
        <ArrowIcon direction="right" />
      </button>

      <nav className="shelf-index" aria-label="Shelf position">
        <div className="shelf-index__ticks">
          {books.map((book, index) => (
            <button
              key={book.id}
              type="button"
              className={index === activeIndex ? "is-active" : ""}
              aria-label={`Browse to ${book.title}`}
              aria-current={index === activeIndex ? "true" : undefined}
              disabled={isFocused}
              onClick={() => engineRef.current?.browseTo(index)}
            >
              <span />
            </button>
          ))}
        </div>
        <div className="input-hint" aria-hidden="true">
          <span>DRAG</span>
          <i />
          <span>SCROLL</span>
          <i />
          <span>ARROW KEYS</span>
        </div>
      </nav>

      <aside
        className="book-details"
        aria-hidden={!isFocused}
        aria-label={selectedBook ? `Details for ${selectedBook.title}` : "Book details"}
        data-testid="book-details"
      >
        {selectedBook ? (
          <div className="book-details__inner">
            <button
              type="button"
              className="back-button"
              data-testid="return-to-shelf"
              onClick={() => engineRef.current?.returnToShelf()}
            >
              <ArrowIcon direction="left" />
              <span>Back to shelf</span>
            </button>

            <div className="book-details__position">
              <span>{String(selectedIndex! + 1).padStart(2, "0")}</span>
              <span>{String(books.length).padStart(2, "0")}</span>
            </div>

            <div className="book-details__copy" ref={detailsCopyRef}>
              <p className="eyebrow">{siteConfig.editionEyebrow}</p>
              <h2>{selectedBook.title}</h2>
              <p className="book-details__author">{selectedBook.author}</p>
              <p className="book-details__description">
                {selectedBook.description}
              </p>

              {selectedBook.quote && (
                <blockquote>
                  <p>“{selectedBook.quote}”</p>
                  <cite>{selectedBook.quoteBy}</cite>
                </blockquote>
              )}

              <dl>
                <div>
                  <dt>Details</dt>
                  <dd>{selectedBook.format}</dd>
                </div>
                <div>
                  <dt>Availability</dt>
                  <dd>{selectedBook.availability}</dd>
                </div>
              </dl>

              <a
                className="official-link"
                data-testid="official-link"
                href={selectedBook.url}
              >
                <span>
                  {selectedBook.linkLabel ?? siteConfig.bookLinkLabel}
                </span>
                <span aria-hidden="true">→</span>
              </a>
            </div>

            <div className="focus-controls" aria-label="How to look at the book">
              <span>Drag to turn it</span>
              <span>Pinch or scroll to zoom</span>
              <button
                type="button"
                data-testid="reset-view"
                onClick={() => engineRef.current?.resetFocusView()}
              >
                Reset view
              </button>
            </div>
          </div>
        ) : null}
      </aside>

      <div className="loading-screen" aria-hidden={ready}>
        <div className="loading-screen__mark">
          <span />
          <span />
          <span />
        </div>
        <p>{booksLoaded ? `Putting ${books.length} books on the shelf` : "Finding the books"}</p>
      </div>

      <p className="independent-note">{siteConfig.independentNote}</p>

      <div className="sr-only" aria-live="polite">
        {isFocused && selectedBook
          ? `Looking at ${selectedBook.title} by ${selectedBook.author}.`
          : `Selected ${activeBook.title} by ${activeBook.author}.`}
      </div>
    </main>
  );
}
