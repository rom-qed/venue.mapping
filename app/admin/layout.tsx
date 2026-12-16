import Image from "next/image";
import Link from "next/link";
import { requireStaff } from "@/lib/auth-users";

export const dynamic = "force-dynamic";
export const metadata = { title: "QED | Venue mapping – coordinator area" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <div className="admin">
      <header className="admin-bar">
        <div className="admin-bar-inner">
          <Link href="/admin" className="admin-brand">
            <Image src="/qed-logo-white.png" alt="QED" width={64} height={32} priority />
            <span>Venue mapping</span>
          </Link>
          <div className="admin-user">
            <span title={user.email}>{user.name}</span>
            {user.canPublish && <span className="admin-role">Publisher</span>}
            <form action="/auth/signout" method="post">
              <button type="submit" className="admin-link">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="admin-main">{children}</div>
    </div>
  );
}
