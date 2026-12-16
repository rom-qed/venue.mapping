import Image from "next/image";

export default function SiteFooter() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <Image src="/qed-logo-white.png" alt="QED" width={80} height={40} />
        <p>
          Organise events that <strong>stand out</strong>
        </p>
      </div>
    </footer>
  );
}
