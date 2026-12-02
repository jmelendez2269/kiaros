'use client'

/** The last resort, when even the app's layout failed. Its own html and body, inline styles only. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'radial-gradient(60% 50% at 50% 0%, #2a2142, #0a0c14 70%)', color: '#e3e2ed', fontFamily: 'Georgia, serif' }}>
        <div style={{ maxWidth: 420, padding: 32, textAlign: 'center' }}>
          <div aria-hidden style={{ width: 44, height: 44, margin: '0 auto 24px', borderRadius: 999, background: 'radial-gradient(circle, #c9b6f6, #a98aef55 55%, transparent 72%)', boxShadow: '0 0 40px #a98aef88' }} />
          <h1 style={{ fontWeight: 400, fontSize: 28, margin: 0 }}>Kairos didn’t open</h1>
          <p style={{ fontFamily: 'system-ui, sans-serif', fontSize: 14, lineHeight: 1.7, color: '#a4a3b1' }}>
            Something on our side got in the way. Nothing you’ve written has been lost.
          </p>
          <button type="button" onClick={reset} style={{ marginTop: 12, padding: '10px 22px', borderRadius: 999, border: '1px solid #a98aef88', background: '#a98aef33', color: '#e3e2ed', fontSize: 14, cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  )
}
