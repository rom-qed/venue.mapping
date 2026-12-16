import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth-users";
import { supabaseAdmin } from "@/lib/supabase";

export default async function EditProposal({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: p } = await supabaseAdmin()
    .from("vm_proposals")
    .select("id, slug, title, client_name, status")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  return (
    <div className="admin-container">
      <p><Link href="/admin">← All venue mappings</Link></p>
      <p className="prow-client">{p.client_name}</p>
      <h1>{p.title}</h1>
      <div className="card empty">
        <h2>Editor coming next</h2>
        <p>
          The page editor (event, venues, photos, pricing, comparison) is the next build step.
          Status: <strong>{p.status}</strong>. Client address: <code>/p/{p.slug}</code>
        </p>
      </div>
    </div>
  );
}
