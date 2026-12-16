"use server";

import { redirect } from "next/navigation";
import { grantAccess, verifyPassword } from "@/lib/auth";
import { getProposalAuth } from "@/lib/data";

export type UnlockState = { error: string | null };

export async function unlock(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const slug = String(formData.get("slug") ?? "");
  const password = String(formData.get("password") ?? "");
  const proposal = slug ? await getProposalAuth(slug) : null;

  if (!proposal || !proposal.password_hash || !verifyPassword(password, proposal.password_hash)) {
    // Small delay to slow down guessing.
    await new Promise((r) => setTimeout(r, 800));
    return { error: "That password doesn't match. Please check the password your QED contact sent you." };
  }

  await grantAccess(slug, proposal.id, proposal.password_hash);
  redirect(`/p/${slug}`);
}
