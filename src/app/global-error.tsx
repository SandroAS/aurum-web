"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", display: "grid", placeItems: "center", minHeight: "100vh", background: "#faf8f3" }}>
        <div style={{ textAlign: "center" }}>
          <h1 style={{ fontFamily: "Georgia, serif", fontSize: 32 }}>Something went wrong</h1>
          <button onClick={reset} style={{ marginTop: 16, padding: "8px 16px" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
