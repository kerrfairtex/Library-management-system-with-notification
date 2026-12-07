"use client";

import { useState } from "react";

/**
 * A book's cover. Tries, in order: the picture a librarian uploaded
 * (`src`), Open Library's free cover for the ISBN, then a lettered
 * placeholder. `default=false` makes Open Library answer 404 when it has no
 * cover, so the image errors and the next choice shows instead of a blank box.
 * The image is decorative (alt=""): the title is always in the page text.
 */
export function BookCover({
  isbn,
  title,
  src,
  size = "M",
  className = "",
}: {
  isbn: string;
  title: string;
  src?: string | null;
  size?: "S" | "M" | "L";
  className?: string;
}) {
  const clean = isbn.replace(/[^0-9Xx]/g, "");
  const candidates = [
    src || null,
    clean.length === 10 || clean.length === 13
      ? `https://covers.openlibrary.org/b/isbn/${clean}-${size}.jpg?default=false`
      : null,
  ].filter((u): u is string => Boolean(u));
  // Keyed by the address list, so a new upload starts from the first choice.
  const key = candidates.join("|");
  const [failed, setFailed] = useState<{ key: string; count: number }>({ key, count: 0 });
  const tried = failed.key === key ? failed.count : 0;
  const current = candidates[tried] ?? null;
  const initial = title.trim().charAt(0).toUpperCase() || "?";

  return (
    <div
      className={`relative aspect-[2/3] overflow-hidden rounded-md border border-[var(--line)] bg-[var(--line)] ${className}`}
    >
      <span
        aria-hidden="true"
        className="text-muted absolute inset-0 flex items-center justify-center text-4xl font-semibold"
      >
        {initial}
      </span>
      {current && (
        // Remote cover of unknown size (Storage or Open Library): next/image
        // would need each host allow-listed and adds nothing for one small image.
        // onError is a load failure, not a user interaction.
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/no-noninteractive-element-interactions
        <img
          key={current}
          src={current}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed({ key, count: tried + 1 })}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </div>
  );
}
