import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import { requireCapability } from "@/lib/authz";
import { updateBookItem, deleteBookItem, getBookItemNotes } from "@/lib/store";
import type { BookItemStatus } from "@/lib/types";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireCapability(
    "books.write",
    "Only librarians and admins can change book copies."
  );
  if (!user) return response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { barcode, status, callNumber, shelfLocation, homeBranch, holdingBranch, notes } = body;
    
    const item = await updateBookItem(id, {
      barcode: barcode !== undefined ? String(barcode).trim() : undefined,
      status: status !== undefined ? String(status) as BookItemStatus : undefined,
      callNumber: callNumber !== undefined ? (callNumber ? String(callNumber).trim() : null) : undefined,
      shelfLocation: shelfLocation !== undefined ? (shelfLocation ? String(shelfLocation).trim() : null) : undefined,
      homeBranch: homeBranch !== undefined ? String(homeBranch).trim() : undefined,
      holdingBranch: holdingBranch !== undefined ? String(holdingBranch).trim() : undefined,
      notes: notes !== undefined ? (notes ? String(notes).trim() : null) : undefined,
    });
    if (!item) return NextResponse.json({ error: "Book copy not found." }, { status: 404 });
    return NextResponse.json(item);
  } catch (error) {
    return serverError("PATCH /api/book-items/[id]", error, { error: error instanceof Error ? error.message : "Couldn’t update book copy. Try again." }, 500);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireCapability(
    "books.write",
    "Only librarians and admins can delete book copies."
  );
  if (!user) return response;

  try {
    const { id } = await params;
    const success = await deleteBookItem(id);
    if (!success) return NextResponse.json({ error: "Book copy not found." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("DELETE /api/book-items/[id]", error, { error: error instanceof Error ? error.message : "Couldn’t delete book copy. Try again." }, 500);
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireCapability(
    "books.write",
    "Only librarians and admins can see notes on book copies."
  );
  if (!user) return response;

  try {
    const { id } = await params;
    const url = new URL(request.url);
    const barcode = url.searchParams.get("barcode");
    if (!barcode) {
      return NextResponse.json({ error: "Scan or type a barcode first." }, { status: 400 });
    }
    const notes = await getBookItemNotes(barcode);
    return NextResponse.json({ notes });
  } catch (error) {
    return serverError("GET /api/book-items/[id]", error, { error: error instanceof Error ? error.message : "Couldn’t get book copy notes. Try again." }, 500);
  }
}
