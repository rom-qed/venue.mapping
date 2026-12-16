import Image from "next/image";

export default function Home() {
  return (
    <>
      <header className="hero">
        <div className="container">
          <Image src="/qed-logo-white.png" alt="QED" width={120} height={59} priority />
          <h1>Venue mapping</h1>
          <p className="hero-sub">Venue proposals prepared by QED for our clients.</p>
        </div>
      </header>

      <main className="container section">
        <div className="card">
          <h2>Looking for your venue proposal?</h2>
          <p>
            Each proposal has its own private link and password. Please use the link
            your QED contact sent you.
          </p>
        </div>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <Image src="/qed-logo-white.png" alt="QED" width={80} height={40} />
          <p>
            Organise events that <strong>stand out</strong>
          </p>
        </div>
      </footer>
    </>
  );
}
