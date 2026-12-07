import { NextResponse } from "next/server";
import { requireCapability } from "@/lib/authz";
import { COVER_BUCKET, COVER_NOT_SET_UP, coverPath, coverPathFromUrl, coverProblem, sniffCoverType } from "@/lib/book-cover";
import { serverError } from "@/lib/server-error";
import { setBookCover } from "@/lib/store";
import { supabase } from "@/lib/supabase";

type Params = { params: Promise<{ id: string }> };

const NOT_SET_UP = COVER_NOT_SET_UP;

/** Removes a replaced picture. A leftover file is harmless, so errors are only logged. */
async function removeOld(url: string | null) {
  const path = coverPathFromUrl(url);
  if (!path) return;
  const { error } = await supabase.storage.from(COVER_BUCKET).remove([path]);
  if (error) console.error("Could not remove old book picture:", error.message);
}

/** POST multipart/form-data with a "file": saves it as the book's picture. */
export async function POST(request: Request, { params }: Params) {
  const { user, response } = await requireCapability("books.write", "Only librarians and admins can add book pictures.");
  if (!user) return response;
  const { id } = await params;

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Choose a picture first." }, { status: 400 });
  }
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Choose a picture first." }, { status: 400 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const problem = coverProblem(bytes);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const type = sniffCoverType(bytes)!;

  try {
    const path = coverPath(id, type.ext);
    const upload = await supabase.storage
      .from(COVER_BUCKET)
      .upload(path, bytes, { contentType: type.mime, cacheControl: "31536000", upsert: false });
    if (upload.error) {
      if (/bucket not found/i.test(upload.error.message)) {
        return NextResponse.json({ error: NOT_SET_UP }, { status: 503 });
      }
      return serverError("POST /api/books/[id]/cover upload", upload.error, { error: "The picture wasn’t saved. Try again." }, 500);
    }
    const url = supabase.storage.from(COVER_BUCKET).getPublicUrl(path).data.publicUrl;

    let saved;
    try {
      saved = await setBookCover(id, url);
    } catch (error) {
      await supabase.storage.from(COVER_BUCKET).remove([path]);
      throw error;
    }
    if (!saved) {
      await supabase.storage.from(COVER_BUCKET).remove([path]);
      return NextResponse.json({ error: "Book not found." }, { status: 404 });
    }
    await removeOld(saved.previous);
    return NextResponse.json(saved.book);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === NOT_SET_UP) return NextResponse.json({ error: NOT_SET_UP }, { status: 503 });
    return serverError("POST /api/books/[id]/cover", error, { error: "The picture wasn’t saved. Try again." }, 500);
  }
}

/** DELETE: removes the book's picture. */
export async function DELETE(_request: Request, { params }: Params) {
  const { user, response } = await requireCapability("books.write", "Only librarians and admins can remove book pictures.");
  if (!user) return response;
  const { id } = await params;
  try {
    const saved = await setBookCover(id, null);
    if (!saved) return NextResponse.json({ error: "Book not found." }, { status: 404 });
    await removeOld(saved.previous);
    return NextResponse.json(saved.book);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === NOT_SET_UP) return NextResponse.json({ error: NOT_SET_UP }, { status: 503 });
    return serverError("DELETE /api/books/[id]/cover", error, { error: "The picture wasn’t removed. Try again." }, 500);
  }
}
