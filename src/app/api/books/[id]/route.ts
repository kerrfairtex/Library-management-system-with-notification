import { NextResponse } from "next/server";
import { requireCapability } from "@/lib/authz";
import { deleteBook, updateBook } from "@/lib/store";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { user, response } = await requireCapability(
    "books.write",
    "Only librarians and admins can update books."
  );
  if (!user) return response;

  try {
    const { id } = await params;
    const body = await request.json();
    const book = await updateBook(id, body);
    if (!book) {
      return NextResponse.json({ error: "Book not found." }, { status: 404 });
    }
    return NextResponse.json(book);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Couldn’t update book. Try again." },
      { status: 400 }
    );
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const { user, response } = await requireCapability(
    "books.write",
    "Only librarians and admins can delete books."
  );
  if (!user) return response;

  try {
    const { id } = await params;
    const ok = await deleteBook(id);
    if (!ok) {
      return NextResponse.json({ error: "Book not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Couldn’t delete book. Try again." },
      { status: 400 }
    );
  }
}
