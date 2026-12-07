"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { catalog } from "./catalog";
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

  const activeBook = catalog[activeIndex];
  const selectedBook = useMemo(
    () => (selectedIndex === null ? null : catalog[selectedIndex]),
    [selectedIndex],
  );
  const isFocused = mode !== "browse";

  /* The details copy is one scroll box reused for every book: start each
   * book at the top, or the title opens scrolled up under the
   * "Back to shelf / 01 — 30" row. */
  const detailsCopyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (detailsCopyRef.current) detailsCopyRef.current.scrollTop = 0;
  }, [selectedIndex]);

  /* Live availability: refresh copy counts from the TRAC desk API so the
   * shelf never shows stale build-time numbers. Falls back silently to the
   * static snapshot if the desk is unreachable. */
  const [, setAvailabilityTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/shelf-availability", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { isbn: string; available_copies: number; total_copies: number; cover_url?: string | null }[] | null) => {
        if (cancelled || !Array.isArray(data)) return;
        const byIsbn = new Map(data.map((d) => [d.isbn, d]));
        catalog.forEach((book, index) => {
          const live = book.isbn ? byIsbn.get(book.isbn) : undefined;
          if (!live) return;
          // A picture uploaded in the Book list replaces the drawn cover.
          // Set on the shared catalog entry too, for a shelf built later.
          if (live.cover_url && /^https:\/\//.test(live.cover_url)) {
            book.coverImage = live.cover_url;
            engineRef.current?.setCover(index, live.cover_url);
          }
          book.availableCopies = live.available_copies;
          book.totalCopies = live.total_copies;
          book.availability =
            live.available_copies > 0
              ? `${live.available_copies} of ${live.total_copies} available`
              : "All copies borrowed";
        });
        setAvailabilityTick((t) => t + 1);
      })
      .catch(() => {
        /* offline / desk unreachable — keep static snapshot */
      });
    return () => {
      cancelled = true;
    };
  }, []);


  useEffect(() => {
    let cancelled = false;
    let engine: import("./ShelfEngine").ShelfEngine | null = null;

    async function start() {
      if (!canvasRef.current) return;
      const [{ ShelfEngine }] = await Promise.all([
        import("./ShelfEngine"),
        document.fonts.ready,
      ]);
      if (cancelled || !canvasRef.current) return;

      engine = new ShelfEngine(canvasRef.current, catalog, {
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
  }, []);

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
        aria-label={`Interactive three-dimensional shelf of ${catalog.length} books. Drag or use the arrow keys to browse. Press Enter to see the chosen book.`}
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
          <span>{String(catalog.length).padStart(2, "0")}</span>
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
        disabled={isFocused || activeIndex === catalog.length - 1}
        onClick={() => engineRef.current?.browseBy(1)}
      >
        <ArrowIcon direction="right" />
      </button>

      <nav className="shelf-index" aria-label="Shelf position">
        <div className="shelf-index__ticks">
          {catalog.map((book, index) => (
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
              <span>{String(catalog.length).padStart(2, "0")}</span>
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
                  <dt>Format</dt>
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
        <p>Assembling {catalog.length} volumes</p>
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
