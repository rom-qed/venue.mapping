import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <>
      <main className="lock">
        <div className="lock-card card">
          <h1>Page not found</h1>
          <p>
            This link doesn&apos;t lead to an active proposal. It may have expired or been
            mistyped. Please check the link your QED contact sent you.
          </p>
          <Link href="/">Back to home</Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
