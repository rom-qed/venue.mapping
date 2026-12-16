"use server";

import { redirect } from "next/navigation";
import { grantAccess, verifyPassword } from "@/lib/auth";
import { getProposalAuth } from "@/lib/data";
import { checkUnlockGate, clearFailedUnlocks, recordFailedUnlock } from "@/lib/rate-limit";

export type UnlockState = { error: string | null };

const slow = () => new Promise((r) => setTimeout(r, 800));
const blockedMsg = (min: number) =>
  `Too many attempts. For security, please wait ${min} minute${min > 1 ? "s" : ""} and try again, or contact your QED contact.`;

export async function unlock(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const slug = String(formData.get("slug") ?? "");
  const password = String(formData.get("password") ?? "").slice(0, 200);
  const proposal = slug ? await getProposalAuth(slug) : null;
  if (!proposal || !proposal.password_hash) {
    await slow();
    return { error: "That password doesn't match. Please check the password your QED contact sent you." };
  }

  const gate = await checkUnlockGate(proposal.id);
  if (gate.blocked) {
    await slow();
    return { error: blockedMsg(gate.retryMin) };
  }

  if (!verifyPassword(password, proposal.password_hash)) {
    await recordFailedUnlock(proposal.id, gate.who);
    await slow();
    const after = await checkUnlockGate(proposal.id);
    return {
      error: after.blocked
        ? blockedMsg(after.retryMin)
        : "That password doesn't match. Please check the password your QED contact sent you.",
    };
  }

  await clearFailedUnlocks(proposal.id, gate.who);
  await grantAccess(slug, proposal.id, proposal.password_hash);
  redirect(`/p/${slug}`);
}
