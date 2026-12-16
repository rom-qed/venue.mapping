import "server-only";
import { supabaseAdmin } from "@/lib/supabase";

export const BUCKET = "venue-mapping";
export const EDITOR_URL_TTL = 6 * 60 * 60; // 6 h: long editing sessions keep working
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel caps request bodies at 4.5 MB

export type EditorPhoto = { id: string; url: string; caption: string; is_cover: boolean };

/** Library photos of one venue, in library order, with signed URLs for the editor. */
export async function listVenuePhotos(venueId: string): Promise<EditorPhoto[]> {
  const db = supabaseAdmin();
  const { data, error } = await db.from("vm_venue_photos").select("*").eq("venue_id", venueId)
    .order("sort_order").order("created_at");
  if (error) throw error;
  if (!data?.length) return [];
  const { data: signed, error: e2 } = await db.storage.from(BUCKET)
    .createSignedUrls(data.map((p) => p.storage_path), EDITOR_URL_TTL);
  if (e2) throw e2;
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return data.filter((p) => urls.get(p.storage_path)).map((p) => ({
    id: p.id, url: urls.get(p.storage_path)!, caption: p.caption ?? "", is_cover: p.is_cover,
  }));
}

/** Detects the real image type from the first bytes (never trust the browser's type). */
export function sniffImage(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}
