import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** Supabase URL without a trailing /rest/v1 (the Data API page shows one). */
export function supabaseUrl(): string {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
  if (!url) throw new Error("SUPABASE_URL must be set");
  return url;
}

export function publishableKey(): string {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!key) throw new Error("SUPABASE_PUBLISHABLE_KEY must be set");
  return key;
}

/** Session-aware Supabase client (publishable key + login cookies). Used for auth only. */
export async function supabaseAuth() {
  const store = await cookies();
  return createServerClient(supabaseUrl(), publishableKey(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

const listEnv = (name: string, fallback = "") =>
  (process.env[name] ?? fallback)
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

/** Only these e-mail domains may use the coordinator area. */
export function isAllowedEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const domain = email.toLowerCase().split("@")[1];
  return listEnv("VM_ALLOWED_DOMAINS", "qed.eu").includes(domain);
}

export type StaffUser = { id: string; email: string; name: string; canPublish: boolean };

/** Local testing only: VM_DEV_STAFF_EMAIL signs in a fake staff user. Never active on Vercel. */
function devUser(): StaffUser | null {
  const email = process.env.VM_DEV_STAFF_EMAIL?.trim().toLowerCase();
  if (!email || process.env.VERCEL === "1") return null;
  return { id: "dev", email, name: "Local Tester", canPublish: listEnv("VM_PUBLISHER_EMAILS").includes(email) };
}

export async function getStaffUser(): Promise<StaffUser | null> {
  const dev = devUser();
  if (dev) return dev;
  const supabase = await supabaseAuth();
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u?.email || !isAllowedEmail(u.email)) return null;
  const meta = u.user_metadata ?? {};
  const name = (meta.full_name || meta.name || u.email.split("@")[0]) as string;
  return {
    id: u.id,
    email: u.email.toLowerCase(),
    name,
    canPublish: listEnv("VM_PUBLISHER_EMAILS").includes(u.email.toLowerCase()),
  };
}

/** Use at the top of every coordinator page and server action. */
export async function requireStaff(): Promise<StaffUser> {
  const user = await getStaffUser();
  if (!user) redirect("/login");
  return user;
}

/** Readable names of the people allowed to publish ("romain.vanhove@qed.eu" → "Romain Vanhove"). */
export function publisherNames(): string[] {
  return listEnv("VM_PUBLISHER_EMAILS").map((e) =>
    e.split("@")[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" "));
}
