import Image from "next/image";
import { redirect } from "next/navigation";
import SiteFooter from "@/components/SiteFooter";
import { getStaffUser } from "@/lib/auth-users";
import { signInWithMicrosoft } from "./actions";

export const metadata = { title: "QED | Coordinator login" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  domain: "Only QED accounts can sign in. Please use your QED Microsoft account.",
  callback: "The sign-in didn't complete. Please try again.",
  start: "We couldn't start the Microsoft sign-in. Please try again in a moment.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getStaffUser()) redirect("/admin");
  const { error } = await searchParams;

  return (
    <>
      <main className="lock">
        <div className="lock-card card">
          <Image src="/qed-logo-color.png" alt="QED" width={100} height={49} priority />
          <h1>Coordinator area</h1>
          <p>Create and manage venue mapping pages. Sign in with your QED Microsoft account.</p>
          {error && (
            <p className="lock-error" role="alert">
              {ERRORS[error] ?? ERRORS.callback}
            </p>
          )}
          <form action={signInWithMicrosoft} className="lock-form">
            <button type="submit" className="btn-primary btn-ms">
              <svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true">
                <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
              </svg>
              Sign in with Microsoft
            </button>
          </form>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
