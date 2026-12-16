import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import ProposalView from "@/components/ProposalView";
import SiteFooter from "@/components/SiteFooter";
import { hasAccess } from "@/lib/auth";
import { getProposalAuth, getProposalPage } from "@/lib/data";
import PasswordForm from "./PasswordForm";

export const dynamic = "force-dynamic";

// Never reveal the proposal title before the password is entered.
export const metadata: Metadata = { title: "QED | Venue proposal" };

export default async function ProposalRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const auth = await getProposalAuth(slug);
  if (!auth) notFound();

  if (!(await hasAccess(slug, auth.id, auth.password_hash))) {
    return (
      <>
        <main className="lock">
          <div className="lock-card card">
            <Image src="/qed-logo-color.png" alt="QED" width={100} height={49} priority />
            <h1>Your venue proposal</h1>
            <p>This page is private. Please enter the password your QED contact sent you.</p>
            <PasswordForm slug={slug} />
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const page = await getProposalPage(slug);
  if (!page) notFound();
  return <ProposalView page={page} />;
}
