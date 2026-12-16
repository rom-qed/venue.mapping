import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { sessionSecret } from "./auth";
import { supabaseAdmin } from "./supabase";

// Per visitor (IP) on one page: 5 wrong passwords in 15 minutes → blocked for the rest of those 15 minutes.
export const PER_VISITOR = { max: 5, windowMin: 15 };
// Per page, all visitors together: 50 wrong passwords in an hour → page login paused (stops guessing from many IPs).
export const PER_PAGE = { max: 50, windowMin: 60 };

/** Keyed hash of the visitor's IP: lets us count attempts without storing the IP itself (GDPR). */
async function clientHash(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHmac("sha256", sessionSecret()).update(`unlock:${ip}`).digest("base64url").slice(0, 32);
}

const since = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

export type Gate = { blocked: false; who: string } | { blocked: true; who: string; retryMin: number };

/** Checked BEFORE the password, so a blocked visitor can't keep guessing (even the right password waits). */
export async function checkUnlockGate(proposalId: string): Promise<Gate> {
  const who = await clientHash();
  try {
    const db = supabaseAdmin();
    const [mine, all] = await Promise.all([
      db.from("vm_unlock_attempts").select("created_at").eq("proposal_id", proposalId).eq("client_hash", who)
        .gte("created_at", since(PER_VISITOR.windowMin)).order("created_at", { ascending: true }),
      db.from("vm_unlock_attempts").select("created_at").eq("proposal_id", proposalId)
        .gte("created_at", since(PER_PAGE.windowMin)).order("created_at", { ascending: true }),
    ]);
    if (mine.error || all.error) throw mine.error ?? all.error;
    const wait = (rows: { created_at: string }[], max: number, windowMin: number) => {
      if (rows.length < max) return 0;
      const oldest = new Date(rows[rows.length - max].created_at).getTime(); // the attempt that must age out
      return Math.max(1, Math.ceil((oldest + windowMin * 60_000 - Date.now()) / 60_000));
    };
    const retryMin = Math.max(wait(mine.data, PER_VISITOR.max, PER_VISITOR.windowMin), wait(all.data, PER_PAGE.max, PER_PAGE.windowMin));
    return retryMin > 0 ? { blocked: true, who, retryMin } : { blocked: false, who };
  } catch (e) {
    // If the attempts table is unavailable, keep pages reachable (the 800 ms delay still applies).
    console.error("unlock gate unavailable:", e);
    return { blocked: false, who };
  }
}

export async function recordFailedUnlock(proposalId: string, who: string) {
  const db = supabaseAdmin();
  const { error } = await db.from("vm_unlock_attempts").insert({ proposal_id: proposalId, client_hash: who });
  if (error) console.error("unlock attempt not recorded:", error.message);
  // Housekeeping: nothing older than a day is kept.
  await db.from("vm_unlock_attempts").delete().lt("created_at", since(24 * 60));
}

/** A successful login clears that visitor's failed attempts on this page. */
export async function clearFailedUnlocks(proposalId: string, who: string) {
  await supabaseAdmin().from("vm_unlock_attempts").delete().eq("proposal_id", proposalId).eq("client_hash", who);
}
