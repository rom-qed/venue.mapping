import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Password hashes are stored as: scrypt$N$r$p$saltB64$hashB64
const N = 16384, R = 8, P = 1, KEYLEN = 32;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");
  const actual = scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p),
  });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function sessionSecret(): string {
  // Dedicated secret if set, otherwise derived from the Supabase secret key.
  const s = process.env.VM_SESSION_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!s) throw new Error("No session secret available");
  return s;
}

// The token is tied to the current password hash: changing the password logs everyone out.
function tokenFor(proposalId: string, passwordHash: string): string {
  return createHmac("sha256", sessionSecret())
    .update(`vm-session:${proposalId}:${passwordHash}`)
    .digest("base64url");
}

export const cookieName = (slug: string) => `vm_${slug.replace(/[^a-z0-9-]/gi, "")}`;
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export async function hasAccess(slug: string, proposalId: string, passwordHash: string | null) {
  if (!passwordHash) return false;
  const value = (await cookies()).get(cookieName(slug))?.value;
  if (!value) return false;
  const expected = Buffer.from(tokenFor(proposalId, passwordHash));
  const got = Buffer.from(value);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

export async function grantAccess(slug: string, proposalId: string, passwordHash: string) {
  (await cookies()).set(cookieName(slug), tokenFor(proposalId, passwordHash), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/p/${slug}`,
    maxAge: COOKIE_MAX_AGE,
  });
}
