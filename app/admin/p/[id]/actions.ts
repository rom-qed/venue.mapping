"use server";

import { requireStaff } from "@/lib/auth-users";
import { slugify } from "@/lib/slug";
import { supabaseAdmin } from "@/lib/supabase";
import {
  optionShort, optionText, parseAmount, AUTO_ROWS, type EditorProposal, type EditorVenue,
} from "@/lib/editor-types";
import { randomBytes } from "node:crypto";

export type SaveResult =
  | { ok: true; updated_at: string }
  | { ok: false; conflict?: { by: string | null; at: string }; error: string };

const clean = (s: string) => s.trim();
const orNull = (s: string) => (s.trim() ? s.trim() : null);
const rows = <T extends Record<string, unknown>>(list: (T & { _k: string })[], fields: (keyof T)[]) =>
  list
    .map((r) => Object.fromEntries(fields.map((f) => [f, String(r[f] ?? "").trim()])))
    .filter((r) => Object.values(r).some(Boolean));

export async function saveProposal(p: EditorProposal, baseUpdatedAt: string): Promise<SaveResult> {
  const user = await requireStaff();
  const db = supabaseAdmin();

  // Optimistic lock: refuse if someone else saved since this editor loaded/saved.
  const { data: current, error: curErr } = await db
    .from("vm_proposals").select("updated_at, updated_by").eq("id", p.id).maybeSingle();
  if (curErr || !current) return { ok: false, error: "This page no longer exists." };
  if (new Date(current.updated_at).getTime() > new Date(baseUpdatedAt).getTime() + 1 && current.updated_by !== user.email) {
    return { ok: false, conflict: { by: current.updated_by, at: current.updated_at }, error: "Someone else saved this page." };
  }

  for (const v of p.venues) {
    const n = parseAmount(v.total);
    if (Number.isNaN(n)) return { ok: false, error: `The total for ${v.name || "a venue"} isn't a number.` };
  }

  const comparisonRows = p.comparison_rows.map((r) => r.label.trim()).filter(Boolean);

  const { data: saved, error } = await db
    .from("vm_proposals")
    .update({
      client_name: clean(p.client_name),
      title: clean(p.title),
      subtitle: orNull(p.subtitle),
      dates_text: orNull(p.dates_text),
      guests_text: orNull(p.guests_text),
      format_text: orNull(p.format_text),
      city: orNull(p.city),
      reference_point: orNull(p.reference_point),
      intro: orNull(p.intro),
      vat_note: orNull(p.vat_note),
      contact_name: orNull(p.contact_name),
      contact_email: orNull(p.contact_email),
      brief: rows(p.brief, ["label", "value"]),
      programme: rows(p.programme, ["time", "label"]),
      comparison_rows: comparisonRows,
      other_venues: rows(p.other_venues, ["name", "reason"]),
      next_steps: rows(p.next_steps, ["title", "text"]),
      updated_by: user.email,
    })
    .eq("id", p.id)
    .select("updated_at")
    .single();
  if (error) return { ok: false, error: "Saving failed. Please try again." };

  // Venues: library fields + per-page fields.
  const keep: string[] = [];
  for (const [i, v] of p.venues.entries()) {
    keep.push(v.pvId);
    const { error: vErr } = await db.from("vm_venues").update({
      name: clean(v.name) || "Untitled venue",
      tagline: orNull(v.tagline),
      address: orNull(v.address),
      website: orNull(v.website),
      latitude: v.latitude,
      longitude: v.longitude,
      updated_by: user.email,
    }).eq("id", v.venueId);
    if (vErr) return { ok: false, error: `Saving ${v.name} failed.` };

    const comparison: Record<string, string> = {};
    for (const label of comparisonRows) {
      comparison[label] = AUTO_ROWS.includes(label)
        ? optionShort(v.option_kind, v.option_date || null, v.option_text || null)
        : (v.comparison[label] ?? "").trim();
    }
    // Photos: null = every library photo (new uploads appear automatically);
    // otherwise the library order minus the photos hidden on this page.
    let photo_ids: string[] | null = null;
    if (v.hidden_photos.length) {
      const { data: lib } = await db.from("vm_venue_photos").select("id").eq("venue_id", v.venueId)
        .order("sort_order").order("created_at");
      photo_ids = (lib ?? []).map((x) => x.id as string).filter((pid) => !v.hidden_photos.includes(pid));
    }
    const record = {
      id: v.pvId,
      photo_ids,
      proposal_id: p.id,
      venue_id: v.venueId,
      sort_order: i + 1,
      option_label: `Option ${i + 1}`,
      option_kind: v.option_kind,
      option_deadline: v.option_date || null,
      availability_text: optionText(v.option_kind, v.option_date || null, v.option_text || null),
      travel_text: orNull(v.travel_text),
      description_override: orNull(v.description),
      pros: v.pros.map((x) => x.text.trim()).filter(Boolean),
      cons: v.cons.map((x) => x.text.trim()).filter(Boolean),
      pricing_rows: rows(v.pricing_rows, ["label", "content"]),
      total_amount: parseAmount(v.total),
      currency: v.currency || "EUR",
      total_label: orNull(v.total_label) ?? "Total (excl. VAT)",
      extra_rows: rows(v.extra_rows, ["label", "content"]),
      footnotes: v.footnotes.map((x) => x.text.trim()).filter(Boolean),
      comparison,
    };
    const { error: pvErr } = await db.from("vm_proposal_venues").upsert(record, { onConflict: "id" });
    if (pvErr) return { ok: false, error: `Saving ${v.name} failed: ${pvErr.message}` };
  }

  let del = db.from("vm_proposal_venues").delete().eq("proposal_id", p.id);
  if (keep.length) del = del.not("id", "in", `(${keep.join(",")})`);
  await del;

  // Touch the proposal again so updated_at reflects venue changes too.
  const { data: touched } = await db.from("vm_proposals").update({ updated_by: user.email })
    .eq("id", p.id).select("updated_at").single();

  return { ok: true, updated_at: touched?.updated_at ?? saved.updated_at };
}

export type LibraryVenue = {
  id: string; name: string; tagline: string | null; city: string | null; address: string | null;
  latitude: number | null; longitude: number | null; website: string | null; description: string | null;
  photos: number; used: number;
};

export async function searchVenues(q: string): Promise<LibraryVenue[]> {
  await requireStaff();
  const db = supabaseAdmin();
  const term = q.trim().replace(/[%,()]/g, " ");
  let query = db.from("vm_venues").select("id, name, tagline, city, address, latitude, longitude, website, description, vm_venue_photos(count), vm_proposal_venues(count)")
    .order("name").limit(12);
  if (term) query = query.or(`name.ilike.%${term}%,city.ilike.%${term}%`);
  const { data } = await query;
  return (data ?? []).map((v) => ({
    id: v.id, name: v.name, tagline: v.tagline, city: v.city, address: v.address,
    latitude: v.latitude, longitude: v.longitude, website: v.website, description: v.description,
    photos: (v.vm_venue_photos as unknown as { count: number }[])?.[0]?.count ?? 0,
    used: (v.vm_proposal_venues as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
}

export async function createVenue(name: string): Promise<LibraryVenue | { error: string }> {
  const user = await requireStaff();
  const n = name.trim();
  if (!n) return { error: "Please type the venue's name." };
  const { data, error } = await supabaseAdmin().from("vm_venues").insert({
    name: n, slug: `${slugify(n) || "venue"}-${randomBytes(2).toString("hex")}`,
    created_by: user.email, updated_by: user.email,
  }).select("id, name, tagline, city, address, latitude, longitude, website, description").single();
  if (error) return { error: "The venue couldn't be created." };
  return { ...data, photos: 0, used: 0 };
}

export async function geocode(address: string): Promise<{ lat: number; lng: number; label: string } | { error: string }> {
  await requireStaff();
  const q = address.trim();
  if (!q) return { error: "Type the address first." };
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "json", limit: "1" })}`,
      { headers: { "User-Agent": "QED-venue-mapping/1.0 (venuemapping.vercel.app)", "Accept-Language": "en" }, cache: "no-store" },
    );
    const data = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    if (!data.length) return { error: "Address not found. Try a shorter version (street, number, city)." };
    return { lat: Number(data[0].lat), lng: Number(data[0].lon), label: data[0].display_name };
  } catch {
    return { error: "The map lookup failed. Try again in a moment." };
  }
}
