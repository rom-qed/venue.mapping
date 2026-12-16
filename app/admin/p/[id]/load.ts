import "server-only";
import { supabaseAdmin } from "@/lib/supabase";
import { key, type EditorProposal, type EditorVenue, type OptionKind } from "@/lib/editor-types";

const k = <T extends object>(o: T) => ({ ...o, _k: key() });
const texts = (a: unknown) => (Array.isArray(a) ? a : []).map((t) => k({ text: String(t) }));

export async function loadEditor(id: string): Promise<EditorProposal | null> {
  const db = supabaseAdmin();
  const { data: p, error } = await db.from("vm_proposals").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!p) return null;

  const { data: rows, error: e2 } = await db
    .from("vm_proposal_venues")
    .select("*, venue:vm_venues(*)")
    .eq("proposal_id", id)
    .order("sort_order");
  if (e2) throw e2;

  const venueIds = (rows ?? []).map((r) => r.venue_id as string);
  const usage = new Map<string, number>();
  const photos = new Map<string, string[]>();
  if (venueIds.length) {
    const { data: uses } = await db.from("vm_proposal_venues").select("venue_id, proposal_id").in("venue_id", venueIds);
    for (const u of uses ?? []) if (u.proposal_id !== id) usage.set(u.venue_id, (usage.get(u.venue_id) ?? 0) + 1);
    const { data: ph } = await db.from("vm_venue_photos").select("id, venue_id").in("venue_id", venueIds);
    for (const x of ph ?? []) photos.set(x.venue_id, [...(photos.get(x.venue_id) ?? []), x.id]);
  }

  const venues: EditorVenue[] = (rows ?? []).map((r) => {
    const v = r.venue;
    const kind = (r.option_kind as OptionKind | null) ?? (r.availability_text ? "custom" : null);
    return {
      pvId: r.id,
      venueId: r.venue_id,
      usage: usage.get(r.venue_id) ?? 0,
      name: v.name ?? "",
      tagline: v.tagline ?? "",
      address: v.address ?? "",
      website: v.website ?? "",
      latitude: v.latitude,
      longitude: v.longitude,
      option_kind: kind,
      option_date: r.option_deadline ?? "",
      option_text: kind === "custom" ? r.availability_text ?? "" : kind === "available_on" ? (r.availability_text ?? "").replace(/^Available on /, "") : "",
      travel_text: r.travel_text ?? "",
      description: r.description_override ?? v.description ?? "",
      pros: texts(r.pros),
      cons: texts(r.cons),
      pricing_rows: (r.pricing_rows ?? []).map((x: { label: string; content: string }) => k({ label: x.label ?? "", content: x.content ?? "" })),
      total: r.total_amount === null || r.total_amount === undefined ? "" : String(r.total_amount),
      currency: r.currency ?? "EUR",
      total_label: r.total_label ?? "Total (excl. VAT)",
      extra_rows: (r.extra_rows ?? []).map((x: { label: string; content: string }) => k({ label: x.label ?? "", content: x.content ?? "" })),
      footnotes: texts(r.footnotes),
      comparison: (r.comparison ?? {}) as Record<string, string>,
      hidden_photos: Array.isArray(r.photo_ids)
        ? (photos.get(r.venue_id) ?? []).filter((pid) => !(r.photo_ids as string[]).includes(pid))
        : [],
    };
  });

  return {
    id: p.id,
    slug: p.slug,
    status: p.status,
    has_password: !!p.password_hash,
    expires_at: p.expires_at ? String(p.expires_at).slice(0, 10) : null,
    updated_at: p.updated_at,
    updated_by: p.updated_by ?? null,
    client_name: p.client_name ?? "",
    title: p.title ?? "",
    subtitle: p.subtitle ?? "",
    dates_text: p.dates_text ?? "",
    guests_text: p.guests_text ?? "",
    format_text: p.format_text ?? "",
    city: p.city ?? "",
    reference_point: p.reference_point ?? "",
    intro: p.intro ?? "",
    vat_note: p.vat_note ?? "",
    contact_name: p.contact_name ?? "",
    contact_email: p.contact_email ?? "",
    brief: (p.brief ?? []).map((x: { label: string; value: string }) => k({ label: x.label ?? "", value: x.value ?? "" })),
    programme: (p.programme ?? []).map((x: { time: string; label: string }) => k({ time: x.time ?? "", label: x.label ?? "" })),
    comparison_rows: (p.comparison_rows ?? []).map((l: string) => k({ label: l })),
    other_venues: (p.other_venues ?? []).map((x: { name: string; reason: string }) => k({ name: x.name ?? "", reason: x.reason ?? "" })),
    next_steps: (p.next_steps ?? []).map((x: { title: string; text: string }) => k({ title: x.title ?? "", text: x.text ?? "" })),
    venues,
  };
}
