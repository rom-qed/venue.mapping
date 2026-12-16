import { requireStaff } from "@/lib/auth-users";
import { supabaseAdmin } from "@/lib/supabase";
import Dashboard, { type Row } from "./Dashboard";

export default async function AdminHome() {
  const user = await requireStaff();
  const { data, error } = await supabaseAdmin()
    .from("vm_proposals")
    .select("id, slug, title, client_name, status, dates_text, city, updated_at, updated_by, vm_proposal_venues(count)")
    .order("updated_at", { ascending: false });
  if (error) throw error;

  const rows: Row[] = (data ?? []).map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    client: p.client_name,
    status: p.status,
    dates: p.dates_text,
    city: p.city,
    updatedAt: p.updated_at,
    updatedBy: p.updated_by,
    venues: (p.vm_proposal_venues as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));

  return <Dashboard rows={rows} firstName={user.name.split(" ")[0]} />;
}
