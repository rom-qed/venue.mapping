import "server-only";
import { supabaseAdmin } from "./supabase";
import type { Photo, Proposal, ProposalPage, ProposalVenue, Venue } from "./types";

const BUCKET = "venue-mapping";
const SIGNED_URL_TTL = 60 * 60; // 1 hour

/** Demo data is only available locally (VM_DEMO=1), never on Vercel. */
export const demoEnabled = () => process.env.VM_DEMO === "1" && process.env.VERCEL !== "1";

/** Local-only: lets drafts open, to preview a page before publishing. Never active on Vercel. */
const draftsVisible = () => process.env.VM_PREVIEW_DRAFTS === "1" && process.env.VERCEL !== "1";

/** Minimal fetch used by the password form: no photos, no venue data. */
export async function getProposalAuth(slug: string) {
  if (demoEnabled() && slug === "demo") {
    const { demoPage } = await import("./demo");
    const p = demoPage().proposal;
    return { id: p.id, password_hash: p.password_hash };
  }
  const proposal = await getVisibleProposal(slug);
  return proposal ? { id: proposal.id, password_hash: proposal.password_hash } : null;
}

async function getVisibleProposal(slug: string): Promise<Proposal | null> {
  const { data, error } = await supabaseAdmin()
    .from("vm_proposals")
    .select("*")
    .eq("slug", slug)
    .in("status", draftsVisible() ? ["published", "draft"] : ["published"])
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (data.expires_at && new Date(data.expires_at) < new Date()) return null;
  return data as Proposal;
}

export async function getProposalPage(slug: string): Promise<ProposalPage | null> {
  if (demoEnabled() && slug === "demo") {
    const { demoPage } = await import("./demo");
    return demoPage();
  }
  const proposal = await getVisibleProposal(slug);
  if (!proposal) return null;
  return buildPage(proposal);
}

/** Staff preview: any status, no expiry check. Callers must check the staff login. */
export async function getProposalPageById(id: string): Promise<ProposalPage | null> {
  const { data, error } = await supabaseAdmin().from("vm_proposals").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? buildPage(data as Proposal) : null;
}

async function buildPage(proposal: Proposal): Promise<ProposalPage> {
  const db = supabaseAdmin();
  const { data: rows, error } = await db
    .from("vm_proposal_venues")
    .select("*, venue:vm_venues(*)")
    .eq("proposal_id", proposal.id)
    .order("sort_order");
  if (error) throw error;

  const venueIds = (rows ?? []).map((r) => r.venue_id as string);
  const { data: photoRows, error: photoErr } = venueIds.length
    ? await db.from("vm_venue_photos").select("*").in("venue_id", venueIds).order("sort_order")
    : { data: [], error: null };
  if (photoErr) throw photoErr;

  const paths = (photoRows ?? []).map((p) => p.storage_path as string);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed, error: signErr } = await db.storage
      .from(BUCKET)
      .createSignedUrls(paths, SIGNED_URL_TTL);
    if (signErr) throw signErr;
    for (const s of signed ?? []) if (s.signedUrl && s.path) urls.set(s.path, s.signedUrl);
  }

  const venues: ProposalVenue[] = (rows ?? []).map((r) => {
    const all: (Photo & { venue_id: string })[] = (photoRows ?? [])
      .filter((p) => p.venue_id === r.venue_id && urls.has(p.storage_path))
      .map((p) => ({
        id: p.id, venue_id: p.venue_id, url: urls.get(p.storage_path)!,
        caption: p.caption, is_cover: p.is_cover,
      }));
    const selected: string[] | null = r.photo_ids;
    const photos = selected
      ? selected.map((id) => all.find((p) => p.id === id)).filter((p): p is (typeof all)[number] => !!p)
      : all;
    return { ...r, venue: r.venue as Venue, photos } as ProposalVenue;
  });

  return { proposal, venues };
}
