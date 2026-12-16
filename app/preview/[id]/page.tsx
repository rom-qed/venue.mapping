import Link from "next/link";
import { notFound } from "next/navigation";
import ProposalView from "@/components/ProposalView";
import { requireStaff } from "@/lib/auth-users";
import { getProposalPageById } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "QED | Preview" };

const NOTE = {
  draft: "Draft preview: the client can't open this page yet.",
  published: "This page is live: this is exactly what the client sees.",
  archived: "Archived: the client can no longer open this page.",
};

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const page = await getProposalPageById(id);
  if (!page) notFound();
  return (
    <>
      <div className={`preview-bar preview-${page.proposal.status}`}>
        <span>{NOTE[page.proposal.status]}</span>
        <Link href={`/admin/p/${id}`}>← Back to the editor</Link>
      </div>
      <ProposalView page={page} />
    </>
  );
}
