"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useState, type FormEvent } from "react";
import { canAccess, roleLabel } from "@/lib/permissions";
import type { Book, BookItem, PublicUser } from "@/lib/types";
import { apiJson, csrfHeaders, useApi } from "@/lib/hooks";
import { friendlyError } from "@/lib/errors";
import { shrinkPicture } from "@/lib/shrink-picture";
import { BookCover } from "@/components/BookCover";
import { useDeskSession } from "@/components/DeskSessionProvider";
import { Badge, Button, buttonClass, ErrorState, Modal, PageHeader, Table, useDialogs } from "@/components/ui";
import { statusLabel, statusTone } from "@/lib/status-tone";

// Force dynamic rendering - this page needs session and database access
export const dynamic = "force-dynamic";

const emptyForm = {
  title: "",
  author: "",
  isbn: "",
  genre: "",
  category: "General",
  shelfLocation: "",
  callNumber: "",
  totalCopies: 1,
  publishedYear: new Date().getFullYear(),
};

const emptyItemForm = {
  bookId: "",
  barcode: "",
  status: "available",
  callNumber: "",
  shelfLocation: "",
  homeBranch: "MAIN",
  holdingBranch: "MAIN",
  notes: "",
};

type BookItemsPage = {
  bookId: string;
  bookItems: BookItem[];
  total: number;
  available: number;
  page: number;
  pages: number;
  pageSize: number;
};

export default function BooksPage() {
  const { session: me } = useDeskSession();
  // GET /api/books returns { books }.
  const { data, loading, error, reload } = useApi<{ books: Book[] }>("/api/books");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Book | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // Book picture chosen in the form: a new file, or a request to remove it.
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const dialogs = useDialogs();

  const [itemsTab, setItemsTab] = useState<string | null>(null);
  const [itemsPage, setItemsPage] = useState(1);
  // Physical copies (barcodes, branches, staff notes) are for catalog
  // editors only; patrons see availability from the book row. Fetched for
  // the open title only, one page at a time.
  const {
    data: itemsData,
    loading: itemsLoading,
    error: itemsError,
    reload: reloadItems,
  } = useApi<BookItemsPage>(
    canAccess(me?.user, "books.write") && itemsTab
      ? `/api/book-items?bookId=${encodeURIComponent(itemsTab)}&page=${itemsPage}`
      : null
  );
  const [itemForm, setItemForm] = useState(emptyItemForm);
  const [itemBusy, setItemBusy] = useState(false);
  const [itemError, setItemError] = useState<string | null>(null);

  const canManageBooks = canAccess(me?.user, "books.write");
  const canRequestBorrow = canAccess(me?.user, "loans.request");

  // Deep link from the home page search: /books?q=<words>
  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search).get("q")?.trim();
    if (!q) return;
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) setQuery(q); });
    return () => { cancelled = true; };
  }, []);

  // Deep link from "Fast cataloging" buttons: /books?add=1
  useEffect(() => {
    if (typeof window === "undefined" || !canManageBooks) return;
    if (new URLSearchParams(window.location.search).get("add") !== "1") return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setEditing(null);
      setForm(emptyForm);
      setFormError(null);
      setOpen(true);
      window.history.replaceState({}, "", window.location.pathname);
    });
    return () => { cancelled = true; };
  }, [canManageBooks]);



  const books = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.books ?? []).filter((b) => {
      if (!q) return true;
      return [b.title, b.author, b.isbn, b.genre, b.category, b.shelfLocation ?? "", b.callNumber ?? ""].some((v) =>
        v.toLowerCase().includes(q)
      );
    });
  }, [data, query]);

  // Ignore a response still showing a previously opened title.
  const itemsPageData = itemsData && itemsData.bookId === itemsTab ? itemsData : null;
  const bookItems = itemsPageData?.bookItems ?? [];

  function openCreate() {
    if (!canManageBooks) return;
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    resetCover();
    setOpen(true);
  }

  function resetCover() {
    setCoverFile(null);
    setCoverPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
    setRemoveCover(false);
  }

  function chooseCover(file: File | undefined) {
    if (!file) return;
    setCoverFile(file);
    setRemoveCover(false);
    setCoverPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
  }

  /** Uploads the chosen picture, or removes the old one. Throws a plain message. */
  async function saveCover(bookId: string, hadCover: boolean) {
    if (coverFile) {
      const body = new FormData();
      body.append("file", await shrinkPicture(coverFile), "cover.jpg");
      const res = await fetch(`/api/books/${bookId}/cover`, {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(friendlyError(res.status, json.error));
    } else if (removeCover && hadCover) {
      await apiJson(`/api/books/${bookId}/cover`, { method: "DELETE" });
    }
  }

  function openEdit(book: Book) {
    if (!canManageBooks) return;
    setEditing(book);
    setForm({
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      genre: book.genre,
      category: book.category ?? "General",
      shelfLocation: book.shelfLocation ?? "",
      callNumber: book.callNumber ?? "",
      totalCopies: book.totalCopies,
      publishedYear: book.publishedYear,
    });
    setFormError(null);
    resetCover();
    setOpen(true);
  }

  function openItemsTab(bookId: string) {
    setItemsTab(itemsTab === bookId ? null : bookId);
    setItemsPage(1);
    if (itemsTab !== bookId) {
      setItemForm({ ...emptyItemForm, bookId });
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canManageBooks) return;
    setBusy(true);
    setFormError(null);
    let saved: Book | null = null;
    try {
      saved = editing
        ? await apiJson<Book>(`/api/books/${editing.id}`, { method: "PATCH", body: JSON.stringify(form) })
        : await apiJson<Book>("/api/books", { method: "POST", body: JSON.stringify(form) });
      await saveCover(saved.id, Boolean(editing?.coverUrl));
      setOpen(false);
      resetCover();
      await reload();
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Try again.";
      if (saved) {
        // The book itself is saved; keep the form open as an edit so a
        // second try only sends the picture again.
        setEditing(saved);
        setFormError(`The book was saved, but the picture wasn\u2019t. ${reason}`);
        await reload();
      } else {
        setFormError(reason || "The book wasn\u2019t saved. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(id: string) {
    if (!canManageBooks) return;
    const ok = await dialogs.confirm({
      title: "Delete this book?",
      message: "It is removed from the book list. This can’t be undone.",
      confirmLabel: "Delete book",
      danger: true,
    });
    if (!ok) return;
    setActionError(null);
    try {
      await apiJson(`/api/books/${id}`, { method: "DELETE" });
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The book wasn’t deleted. Try again.");
    }
  }

  async function createItem(e: FormEvent) {
    e.preventDefault();
    if (!canManageBooks) return;
    setItemBusy(true);
    setItemError(null);
    try {
      await apiJson("/api/book-items", {
        method: "POST",
        body: JSON.stringify(itemForm),
      });
      setItemForm({ ...emptyItemForm, bookId: itemForm.bookId });
      await reloadItems();
    } catch (err) {
      setItemError(err instanceof Error ? err.message : "Not saved. Try again.");
    } finally {
      setItemBusy(false);
    }
  }

  async function deleteItem(id: string) {
    if (!canManageBooks) return;
    const ok = await dialogs.confirm({
      title: "Delete this copy?",
      message: "This copy is deleted from the book list. This can’t be undone.",
      confirmLabel: "Delete copy",
      danger: true,
    });
    if (!ok) return;
    setItemError(null);
    try {
      await apiJson(`/api/book-items/${id}`, { method: "DELETE" });
      // Deleting the only copy on a later page would leave it empty: step
      // back a page (the new URL refetches). Otherwise reload this page.
      if (bookItems.length === 1 && itemsPage > 1) setItemsPage(itemsPage - 1);
      else await reloadItems();
    } catch (err) {
      setItemError(err instanceof Error ? err.message : "The copy wasn’t deleted. Try again.");
    }
  }

  return (
    <div>
      <PageHeader
        // Borrowers reach this page from "Find books"; staff from "Book list".
        title={canManageBooks || !canRequestBorrow ? "Book list" : "Find books"}
        subtitle={
          canManageBooks
            ? "Add books and see how many copies are on the shelf."
            : canRequestBorrow
              ? "Search for a book. If a copy is on the shelf, press Request to borrow."
              : me?.user
              ? `Signed in as ${roleLabel(me.user.role)}. You can browse the books, but only librarians and admins can change the list.`
              : "You can browse the books here. Only librarians and admins can change the list."
        }
        action={
          canManageBooks ? (
            <Button variant="primary" onClick={openCreate}>
              Add book
            </Button>
          ) : undefined
        }
      />

      <div className="panel p-4 md:p-5">
        <div className="mb-4">
          <input
            type="search"
            aria-label="Search for books"
            className="field max-w-md"
            placeholder="Search title, author, ISBN, or genre"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {actionError && <ErrorState message={actionError} />}

        <Table
          caption="Book list"
          columns={[
            "Title",
            "Author",
            "Category",
            "Shelf / call number",
            "Copies",
            ...(canManageBooks ? ["Each copy"] : []),
            "Year",
            { label: "Actions", hideLabel: true },
          ]}
          loading={loading}
          error={error}
          onRetry={reload}
          isEmpty={books.length === 0}
          empty={{
            title: query ? "No books match your search" : "No books yet",
            body: query ? "Try a shorter search or check the spelling." : canManageBooks ? "Add your first title with Add book." : "There are no books yet.",
          }}
        >
                {books.map((book) => {
                  const items = itemsTab === book.id ? bookItems : [];
                  return (
                    <React.Fragment key={book.id}>
                      <tr>
                        <td>
                          <div className="flex items-start gap-3">
                            <BookCover isbn={book.isbn} title={book.title} src={book.coverUrl} size="S" className="w-10 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold">{book.title}</p>
                              <p className="text-xs text-muted">{book.isbn}</p>
                            </div>
                          </div>
                        </td>
                        <td>{book.author}</td>
                        <td>
                          <Badge tone="info">{book.category}</Badge>
                          <p className="mt-1 text-xs text-muted">
                            {book.genre}
                          </p>
                        </td>
                        <td>
                          <p>{book.shelfLocation || "—"}</p>
                          <p className="text-xs text-muted">
                            {book.callNumber || ""}
                          </p>
                        </td>
                        <td>
                          <Badge tone={book.availableCopies === 0 ? "danger" : "ok"}>
                            {book.availableCopies}/{book.totalCopies}
                          </Badge>
                        </td>
                        {canManageBooks && (
                          <td>
                            <button
                              type="button"
                              className={buttonClass(itemsTab === book.id ? "primary" : "ghost")}
                              aria-expanded={itemsTab === book.id}
                              onClick={() => openItemsTab(book.id)}
                            >
                              Copies
                            </button>
                          </td>
                        )}
                        <td>{book.publishedYear}</td>
                        <td>
                          <div className="flex justify-end gap-2">
                            {canManageBooks && (
                              <>
                                <Button variant="ghost" onClick={() => openEdit(book)}>
                                  Edit
                                </Button>
                                <Button variant="danger" onClick={() => onDelete(book.id)}>
                                  Delete
                                </Button>
                              </>
                            )}
                            {canRequestBorrow && !canManageBooks && (
                              <Link
                                href={`/borrow?isbn=${encodeURIComponent(book.isbn)}`}
                                className="btn btn-primary"
                              >
                                Request to borrow
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                      {canManageBooks && itemsTab === book.id && (
                        <tr>
                          <td colSpan={8}>
                            <div className="border-t border-[var(--line)] py-4">
                              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h2 className="text-lg font-semibold">Copies of {"\u201c"}{book.title}{"\u201d"}</h2>
                                  {itemsPageData && (
                                    <p className="text-muted text-sm">
                                      {itemsPageData.total} {itemsPageData.total === 1 ? "copy" : "copies"} · {itemsPageData.available} available
                                    </p>
                                  )}
                                </div>
                                <Button
                                  variant="primary"
                                  onClick={() => {
                                    setItemForm({ ...emptyItemForm, bookId: book.id });
                                  }}
                                >
                                  Add copy
                                </Button>
                              </div>

                              {itemsError ? (
                                <ErrorState message={itemsError} onRetry={() => void reloadItems()} />
                              ) : !itemsPageData ? (
                                <p className="text-muted text-sm" role="status">{itemsLoading ? "Loading copies…" : ""}</p>
                              ) : items.length === 0 ? (
                                <p className="text-muted text-sm">No copies added yet.</p>
                              ) : (
                                <>
                                <Table
                                  caption={`Copies of ${book.title}, page ${itemsPageData.page} of ${itemsPageData.pages}`}
                                  columns={["Barcode", "Status", "Call number", "Shelf location", "Owned by", "Now at", "Notes", { label: "Actions", hideLabel: true }]}
                                >
                                      {items.map((item) => (
                                        <tr key={item.id}>
                                          <td className="font-mono">{item.barcode}</td>
                                          <td>
                                            <Badge tone={statusTone(item.status)}>{statusLabel(item.status)}</Badge>
                                          </td>
                                          <td>{item.callNumber || "—"}</td>
                                          <td>{item.shelfLocation || "—"}</td>
                                          <td>{item.homeBranch}</td>
                                          <td>{item.holdingBranch}</td>
                                          <td>{item.notes || "—"}</td>
                                          <td>
                                            <div className="flex justify-end gap-2">
                                              <Button variant="danger" onClick={() => deleteItem(item.id)}>
                                                Delete
                                              </Button>
                                            </div>
                                          </td>
                                        </tr>
                                      ))}
                                </Table>
                                {itemsPageData.pages > 1 && (
                                  <nav aria-label="Copy pages" className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-muted text-sm" aria-live="polite">
                                      {(itemsPageData.page - 1) * itemsPageData.pageSize + 1}–
                                      {Math.min(itemsPageData.page * itemsPageData.pageSize, itemsPageData.total)} of {itemsPageData.total}
                                    </p>
                                    <div className="flex gap-2">
                                      <Button
                                        variant="ghost"
                                        disabled={itemsPageData.page <= 1 || itemsLoading}
                                        onClick={() => setItemsPage(itemsPageData.page - 1)}
                                      >
                                        Previous page
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        disabled={itemsPageData.page >= itemsPageData.pages || itemsLoading}
                                        onClick={() => setItemsPage(itemsPageData.page + 1)}
                                      >
                                        Next page
                                      </Button>
                                    </div>
                                  </nav>
                                )}
                                </>
                              )}

                              <form onSubmit={createItem} className="mt-4 space-y-3">
                                {itemError && <ErrorState message={itemError} />}
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                  <input type="hidden" name="bookId" value={itemForm.bookId} />
                                  <div>
                                    <label className="label" htmlFor="item-barcode">Barcode *</label>
                                    <input
                                      id="item-barcode"
                                      className="field"
                                      required
                                      value={itemForm.barcode}
                                      onChange={(e) => setItemForm((f) => ({ ...f, barcode: e.target.value }))}
                                      placeholder="Scan or enter barcode"
                                    />
                                  </div>
                                  <div>
                                    <label className="label" htmlFor="item-status">Status *</label>
                                    <select
                                      id="item-status"
                                      className="field"
                                      value={itemForm.status}
                                      onChange={(e) => setItemForm((f) => ({ ...f, status: e.target.value }))}
                                    >
                                      <option value="available">Available</option>
                                      <option value="on_loan">Borrowed</option>
                                      <option value="not_for_loan">Library use only</option>
                                      <option value="damaged">Damaged</option>
                                      <option value="lost">Lost</option>
                                      <option value="withdrawn">No longer used</option>
                                      <option value="in_transit">In Transit</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="label" htmlFor="item-homeBranch">Library that owns it *</label>
                                    <input
                                      id="item-homeBranch"
                                      className="field"
                                      required
                                      value={itemForm.homeBranch}
                                      onChange={(e) => setItemForm((f) => ({ ...f, homeBranch: e.target.value }))}
                                      placeholder="MAIN"
                                    />
                                  </div>
                                  <div>
                                    <label className="label" htmlFor="item-holdingBranch">Library where it is now *</label>
                                    <input
                                      id="item-holdingBranch"
                                      className="field"
                                      required
                                      value={itemForm.holdingBranch}
                                      onChange={(e) => setItemForm((f) => ({ ...f, holdingBranch: e.target.value }))}
                                      placeholder="MAIN"
                                    />
                                  </div>
                                  <div className="md:col-span-2">
                                    <label className="label" htmlFor="item-callNumber">Call number</label>
                                    <input
                                      id="item-callNumber"
                                      className="field"
                                      value={itemForm.callNumber}
                                      onChange={(e) => setItemForm((f) => ({ ...f, callNumber: e.target.value }))}
                                      placeholder="e.g. 630 S12i"
                                    />
                                  </div>
                                  <div className="md:col-span-2">
                                    <label className="label" htmlFor="item-shelfLocation">Shelf location</label>
                                    <input
                                      id="item-shelfLocation"
                                      className="field"
                                      value={itemForm.shelfLocation}
                                      onChange={(e) => setItemForm((f) => ({ ...f, shelfLocation: e.target.value }))}
                                      placeholder="like Shelf A-3, Row 2"
                                    />
                                  </div>
                                  <div className="md:col-span-4">
                                    <label className="label" htmlFor="item-notes">Notes (staff only)</label>
                                    <input
                                      id="item-notes"
                                      className="field"
                                      value={itemForm.notes}
                                      onChange={(e) => setItemForm((f) => ({ ...f, notes: e.target.value }))}
                                      placeholder="Notes for staff, like the book’s condition"
                                    />
                                  </div>
                                </div>
                                <div className="flex justify-end gap-2 pt-2">
                                  <Button variant="ghost" onClick={() => setItemsTab(null)}>
                                    Close
                                  </Button>
                                  <Button type="submit" variant="primary" busy={itemBusy} busyLabel="Adding…">
                                    Add copy
                                  </Button>
                                </div>
                              </form>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
        </Table>
      </div>

      <Modal
        open={open && canManageBooks}
        title={editing ? "Edit book" : "Add book"}
        onClose={() => setOpen(false)}
      >
        <form className="space-y-3" onSubmit={onSubmit}>
          {formError && <ErrorState message={formError} />}
          <fieldset className="flex items-start gap-4">
            <legend className="label mb-1">Book picture</legend>
            <div className="w-24 shrink-0">
              {coverPreview ? (
                // A local preview of the chosen file (blob: URL); next/image can't load it.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={coverPreview}
                  alt="The chosen book cover"
                  className="aspect-[2/3] w-full rounded-md border border-[var(--line)] object-cover"
                />
              ) : (
                <BookCover
                  isbn={form.isbn}
                  title={form.title || "?"}
                  src={removeCover ? null : editing?.coverUrl}
                  size="M"
                />
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-2 text-sm">
              <p className="text-muted">
                Take a photo of the front cover, or choose a picture. JPG, PNG or WebP.
              </p>
              <label className={`${buttonClass("secondary")} cursor-pointer self-start focus-within:ring-2 focus-within:ring-[var(--jade)]`}>
                {coverPreview || (editing?.coverUrl && !removeCover) ? "Change picture" : "Add picture"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    chooseCover(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {(coverPreview || (editing?.coverUrl && !removeCover)) && (
                <Button
                  variant="ghost"
                  className="self-start"
                  onClick={() => {
                    // A newly chosen file goes back to the saved picture;
                    // otherwise the saved picture is removed on save.
                    if (coverPreview) resetCover();
                    else setRemoveCover(true);
                  }}
                >
                  Remove picture
                </Button>
              )}
            </div>
          </fieldset>
          {([
            ["title", "Title"],
            ["author", "Author"],
            ["isbn", "ISBN"],
            ["genre", "Genre"],
          ] as const)
            .map(([key, label]) => (
            <div key={key}>
              <label className="label" htmlFor={key}>
                {label}
              </label>
              <input
                id={key}
                className="field"
                required
                value={form[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              />
            </div>
          ))}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="category">
                Category
              </label>
              <input
                id="category"
                className="field"
                list="category-options"
                placeholder="e.g. Agriculture"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              />
              <datalist id="category-options">
                {[
                  "Agriculture",
                  "Science",
                  "Technology",
                  "Computer / ICT",
                  "Engineering",
                  "Education",
                  "Mathematics",
                  "Language",
                  "Literature",
                  "History",
                  "Religion",
                  "Arts",
                  "Health",
                  "Reference",
                  "General",
                ].map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="label" htmlFor="shelfLocation">
                Shelf location
              </label>
              <input
                id="shelfLocation"
                className="field"
                placeholder="like Shelf A-3, Row 2"
                value={form.shelfLocation}
                onChange={(e) => setForm((f) => ({ ...f, shelfLocation: e.target.value }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="callNumber">
                Call number
              </label>
              <input
                id="callNumber"
                className="field"
                placeholder='like 630 S12i (on the spine label)'
                value={form.callNumber}
                onChange={(e) => setForm((f) => ({ ...f, callNumber: e.target.value }))}
              />
            </div>
            <div>
              <label className="label" htmlFor="totalCopies">
                Total copies
              </label>
              <input
                id="totalCopies"
                className="field"
                type="number"
                min={1}
                required
                value={form.totalCopies}
                onChange={(e) =>
                  setForm((f) => ({ ...f, totalCopies: Number(e.target.value) }))
                }
              />
            </div>
            <div>
              <label className="label" htmlFor="publishedYear">
                Year
              </label>
              <input
                id="publishedYear"
                className="field"
                type="number"
                min={1000}
                max={2100}
                required
                value={form.publishedYear}
                onChange={(e) =>
                  setForm((f) => ({ ...f, publishedYear: Number(e.target.value) }))
                }
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" busy={busy} busyLabel="Saving…">
              Save book
            </Button>
          </div>
        </form>
      </Modal>
      {dialogs.element}
    </div>
  );
}
