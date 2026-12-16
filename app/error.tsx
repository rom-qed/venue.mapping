"use client";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <main className="lock">
      <div className="lock-card card">
        <h1>Something went wrong</h1>
        <p>
          We couldn&apos;t load this page right now. Please try again in a moment. If it keeps
          happening, contact your QED contact.
        </p>
        <button type="button" className="btn-primary" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
