"use client";

/** Last-resort error page when the root layout itself fails. Plain HTML, no app styles assumed. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en-IN">
      <body>
        <main>
          <h1>Something went wrong</h1>
          <p role="alert">The app couldn’t load. Please try again in a moment.</p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
