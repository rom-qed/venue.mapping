"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth-users";
import { proposalSlug } from "@/lib/slug";
import { supabaseAdmin } from "@/lib/supabase";

export type CreateState = { error: string | null };

export async function createProposal(_prev: CreateState, form: FormData): Promise<CreateState> {
  const user = await requireStaff();
  const client = String(form.get("client_name") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  if (!client || !title) return { error: "Please fill in both the client and the event title." };

  const { data, error } = await supabaseAdmin()
    .from("vm_proposals")
    .insert({
      slug: proposalSlug(title),
      client_name: client,
      title,
      subtitle: "Venue mapping",
      status: "draft",
      next_steps: [
        { title: "Choose your venue", text: "Options are held until the dates shown for each venue." },
        { title: "QED secures the booking", text: "We confirm the option in writing and finalise the contract with the venue." },
        { title: "QED confirms the details", text: "Menu and drinks, seating, AV and all practical arrangements." },
      ],
      created_by: user.email,
      updated_by: user.email,
    })
    .select("id")
    .single();
  if (error) return { error: "The page couldn't be created. Please try again." };
  redirect(`/admin/p/${data.id}`);
}
