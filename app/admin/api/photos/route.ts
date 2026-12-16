import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getStaffUser } from "@/lib/auth-users";
import { supabaseAdmin } from "@/lib/supabase";
import { BUCKET, EDITOR_URL_TTL, MAX_UPLOAD_BYTES, sniffImage } from "@/lib/photos";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Upload one photo (already resized in the browser) into a library venue. */
export async function POST(req: Request) {
  const user = await getStaffUser();
  if (!user) return fail("Please sign in again.", 401);

  let form: FormData;
  try { form = await req.formData(); } catch { return fail("The upload was interrupted."); }
  const venueId = String(form.get("venueId") ?? "");
  const file = form.get("file");
  if (!/^[0-9a-f-]{36}$/i.test(venueId)) return fail("Unknown venue.");
  if (!(file instanceof Blob) || file.size === 0) return fail("No file received.");
  if (file.size > MAX_UPLOAD_BYTES) return fail("This photo is too large, even after resizing.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) return fail("Only JPEG, PNG or WebP photos can be uploaded.");

  const db = supabaseAdmin();
  const { data: venue } = await db.from("vm_venues").select("id").eq("id", venueId).maybeSingle();
  if (!venue) return fail("This venue no longer exists.", 404);

  const path = `venues/${venueId}/${randomUUID()}.${EXT[type]}`;
  const { error: upErr } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: false });
  if (upErr) return fail(`Storage refused the photo: ${upErr.message}`, 500);

  const { data: existing } = await db.from("vm_venue_photos").select("sort_order, is_cover").eq("venue_id", venueId);
  const nextOrder = Math.max(0, ...(existing ?? []).map((p) => p.sort_order ?? 0)) + 1;
  const hasCover = (existing ?? []).some((p) => p.is_cover);
  const caption = String(form.get("caption") ?? "").trim().slice(0, 200) || null;

  const { data: row, error } = await db.from("vm_venue_photos")
    .insert({ venue_id: venueId, storage_path: path, caption, sort_order: nextOrder, is_cover: !hasCover })
    .select("*").single();
  if (error || !row) {
    await db.storage.from(BUCKET).remove([path]);
    return fail("Saving the photo failed.", 500);
  }
  await db.from("vm_venues").update({ updated_by: user.email }).eq("id", venueId);

  const { data: signed } = await db.storage.from(BUCKET).createSignedUrl(path, EDITOR_URL_TTL);
  return NextResponse.json({
    photo: { id: row.id, url: signed?.signedUrl ?? "", caption: row.caption ?? "", is_cover: row.is_cover },
  });
}
