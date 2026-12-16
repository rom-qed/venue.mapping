import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Server-only Supabase client using the secret key. Never import from client components. */
export function supabaseAdmin(): SupabaseClient {
  if (client) return client;
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  // Accept the URL with or without a trailing /rest/v1/ (the Data API page shows it with one).
  const url = process.env.SUPABASE_URL?.trim()
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/, "");
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}
