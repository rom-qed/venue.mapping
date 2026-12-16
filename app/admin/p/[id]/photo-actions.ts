"use server";

import { requireStaff } from "@/lib/auth-users";
import { supabaseAdmin } from "@/lib/supabase";
import { BUCKET, listVenuePhotos, type EditorPhoto } from "@/lib/photos";

type R = { ok: true } | { ok: false; error: string };
const uuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function getPhotos(venueId: string): Promise<EditorPhoto[]> {
  await requireStaff();
  if (!uuid(venueId)) return [];
  return listVenuePhotos(venueId);
}

export async function reorderPhotos(venueId: string, ids: string[]): Promise<R> {
  const user = await requireStaff();
  if (!uuid(venueId) || !ids.every(uuid)) return { ok: false, error: "Invalid request." };
  const db = supabaseAdmin();
  for (let i = 0; i < ids.length; i++) {
    const { error } = await db.from("vm_venue_photos").update({ sort_order: i + 1 }).eq("id", ids[i]).eq("venue_id", venueId);
    if (error) return { ok: false, error: "Saving the new order failed." };
  }
  await db.from("vm_venues").update({ updated_by: user.email }).eq("id", venueId);
  return { ok: true };
}

export async function setCaption(photoId: string, caption: string): Promise<R> {
  await requireStaff();
  if (!uuid(photoId)) return { ok: false, error: "Invalid request." };
  const { error } = await supabaseAdmin().from("vm_venue_photos")
    .update({ caption: caption.trim().slice(0, 200) || null }).eq("id", photoId);
  return error ? { ok: false, error: "Saving the caption failed." } : { ok: true };
}

export async function setCover(venueId: string, photoId: string): Promise<R> {
  await requireStaff();
  if (!uuid(venueId) || !uuid(photoId)) return { ok: false, error: "Invalid request." };
  const db = supabaseAdmin();
  const a = await db.from("vm_venue_photos").update({ is_cover: false }).eq("venue_id", venueId).neq("id", photoId);
  const b = await db.from("vm_venue_photos").update({ is_cover: true }).eq("id", photoId).eq("venue_id", venueId);
  return a.error || b.error ? { ok: false, error: "Saving the cover failed." } : { ok: true };
}

/** Deletes a photo from the venue library (all pages), its file, and any page selections. */
export async function deletePhoto(venueId: string, photoId: string): Promise<R> {
  const user = await requireStaff();
  if (!uuid(venueId) || !uuid(photoId)) return { ok: false, error: "Invalid request." };
  const db = supabaseAdmin();
  const { data: photo } = await db.from("vm_venue_photos").select("storage_path, is_cover")
    .eq("id", photoId).eq("venue_id", venueId).maybeSingle();
  if (!photo) return { ok: true };

  const { data: pages } = await db.from("vm_proposal_venues").select("id, photo_ids").contains("photo_ids", [photoId]);
  for (const pg of pages ?? []) {
    const left = (pg.photo_ids as string[]).filter((x) => x !== photoId);
    await db.from("vm_proposal_venues").update({ photo_ids: left }).eq("id", pg.id);
  }
  const { error } = await db.from("vm_venue_photos").delete().eq("id", photoId);
  if (error) return { ok: false, error: "Deleting the photo failed." };
  await db.storage.from(BUCKET).remove([photo.storage_path]);

  if (photo.is_cover) { // hand the cover to the next photo
    const { data: next } = await db.from("vm_venue_photos").select("id").eq("venue_id", venueId).order("sort_order").limit(1);
    if (next?.[0]) await db.from("vm_venue_photos").update({ is_cover: true }).eq("id", next[0].id);
  }
  await db.from("vm_venues").update({ updated_by: user.email }).eq("id", venueId);
  return { ok: true };
}
