"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseAuth } from "@/lib/auth-users";

export async function signInWithMicrosoft() {
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const supabase = await supabaseAuth();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "azure",
    options: { scopes: "email openid profile", redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) redirect("/login?error=start");
  redirect(data.url);
}
