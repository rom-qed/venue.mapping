"use server";

import { hashPassword } from "@/lib/auth";
import { requireStaff } from "@/lib/auth-users";
import { runChecks, type Check } from "@/lib/checks";
import { generatePassword } from "@/lib/passwords";
import { supabaseAdmin } from "@/lib/supabase";
import { loadEditor } from "./load";

export type PublishResult =
  | { ok: true; status: "published"; password: string | null; updated_at: string; expires_at: string | null }
  | { ok: false; error: string; checks?: Check[] };
export type StatusResult = { ok: true; status: "draft" | "archived"; updated_at: string } | { ok: false; error: string };

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s).getTime());

async function publisher() {
  const user = await requireStaff();
  return user.canPublish ? user : null;
}

/**
 * Publish (or update the settings of a published page). A new password is generated unless
 * keepPassword is set and one exists. Blocking checks are re-run here, on the saved data.
 */
export async function publishProposal(
  id: string, opts: { keepPassword: boolean; expiresAt: string | null },
): Promise<PublishResult> {
  const user = await publisher();
  if (!user) return { ok: false, error: "Only publishers can publish pages." };
  if (opts.expiresAt && !isDate(opts.expiresAt)) return { ok: false, error: "The end date isn't valid." };
  if (opts.expiresAt && new Date(opts.expiresAt + "T23:59:59") < new Date()) return { ok: false, error: "The end date is in the past." };

  const p = await loadEditor(id);
  if (!p) return { ok: false, error: "This page no longer exists." };
  if (p.status === "archived") return { ok: false, error: "Restore the page before publishing it." };

  const db = supabaseAdmin();
  const visible: Record<string, number> = {};
  if (p.venues.length) {
    const { data: ph } = await db.from("vm_venue_photos").select("id, venue_id").in("venue_id", p.venues.map((v) => v.venueId));
    for (const v of p.venues) visible[v.venueId] = (ph ?? []).filter((x) => x.venue_id === v.venueId && !v.hidden_photos.includes(x.id)).length;
  }
  const blocking = runChecks(p, visible).filter((c) => c.level === "error");
  if (blocking.length) return { ok: false, error: "Some points must be fixed first.", checks: blocking };

  const keep = opts.keepPassword && p.has_password;
  const password = keep ? null : generatePassword();
  const { data, error } = await db.from("vm_proposals").update({
    status: "published",
    ...(password ? { password_hash: hashPassword(password) } : {}),
    expires_at: opts.expiresAt ? `${opts.expiresAt}T23:59:59+01:00` : null,
    updated_by: user.email,
  }).eq("id", id).select("updated_at").single();
  if (error || !data) return { ok: false, error: "Publishing failed. Please try again." };
  return { ok: true, status: "published", password, updated_at: data.updated_at, expires_at: opts.expiresAt };
}

async function setStatus(id: string, status: "draft" | "archived", from: string[]): Promise<StatusResult> {
  const user = await publisher();
  if (!user) return { ok: false, error: "Only publishers can do this." };
  const { data, error } = await supabaseAdmin().from("vm_proposals")
    .update({ status, updated_by: user.email }).eq("id", id).in("status", from).select("updated_at").maybeSingle();
  if (error) return { ok: false, error: "That didn't work. Please try again." };
  if (!data) return { ok: false, error: "The page changed in the meantime. Reload it." };
  return { ok: true, status, updated_at: data.updated_at };
}

/** Takes the page offline; it stays editable and can be published again (same password if kept). */
export async function unpublishProposal(id: string) { return setStatus(id, "draft", ["published"]); }
export async function archiveProposal(id: string) { return setStatus(id, "archived", ["draft", "published"]); }
export async function restoreProposal(id: string) { return setStatus(id, "draft", ["archived"]); }
