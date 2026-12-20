"use client";

// Root layout унасан үед л харагдана: өөрийн <html>, <body>-той, global style байхгүй тул inline style.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <html lang="mn">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", minHeight: "100vh", display: "grid", placeItems: "center", textAlign: "center", padding: 24 }}>
        <main role="alert" style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>Ямар нэг юм буруу боллоо</h1>
          <p style={{ color: "#666", margin: "0 0 20px" }}>Сайтыг ачаалж чадсангүй. Дахин оролдоно уу.</p>
          {digest && <p style={{ color: "#888", fontSize: 12 }}>Алдааны код: {digest}</p>}
          <button onClick={() => retry()} style={{ padding: "10px 24px", borderRadius: 999, border: 0, background: "#111", color: "#fff", fontSize: 16, cursor: "pointer" }}>
            Дахин оролдох
          </button>
        </main>
      </body>
    </html>
  );
}
