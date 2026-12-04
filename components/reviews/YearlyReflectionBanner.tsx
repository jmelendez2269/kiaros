import Link from 'next/link'
import { K, StarField } from '@/components/almanac'
import { shortDay, type TimelineUnwrapped } from '@/lib/reviews/year-timeline'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

const mono = { fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, letterSpacing: '0.01em', color: K.inkDim } as const

/** The yearly reflection at the end of Reviews: waiting while the year runs, then ready to read. */
export function YearlyReflectionBanner({ year, unwrapped }: { year: number; unwrapped: TimelineUnwrapped }) {
  const waiting = unwrapped.state === 'waiting'
  return (
    <section aria-label="Yearly reflection" className="rv-banner relative flex flex-wrap items-end justify-between gap-5 overflow-hidden rounded-2xl p-7"
      style={{ border: `1px solid ${K.line}`, background: `radial-gradient(80% 140% at 20% 0%, ${ACCENT.deeper}33, transparent 65%), radial-gradient(50% 90% at 100% 100%, ${ACCENT.base}1a, transparent 70%), ${K.midnight}` }}>
      <StarField count={28} seed={3} opacity={0.55} />
      <span aria-hidden className="ih-breathe pointer-events-none absolute rounded-full" style={{ right: -60, top: -60, width: 260, height: 260, background: `radial-gradient(circle, ${ACCENT.base}33, transparent 65%)` }} />
      <div aria-hidden className="ih-horizon pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${ACCENT.base}88, transparent)` }} />
      <div className="relative grid max-w-xl gap-2 rounded-2xl p-5" style={{ background: 'hsl(var(--stone-950) / 0.7)', border: `1px solid ${ACCENT.base}22`, backdropFilter: 'blur(2px)' }}>
        <span style={mono}>Yearly reflection · {year}</span>
        <span style={{ fontFamily: K.fSerif, fontWeight: 500, fontSize: 32, lineHeight: 1.15 }}>
          {waiting ? `your ${year}, unwrapped on ${shortDay(unwrapped.opensOn)}.` : `your ${year}, unwrapped.`}
        </span>
        <span style={{ fontSize: 14, lineHeight: 1.6, color: K.inkDim }}>
          {waiting
            ? `Story, full report and a card to share, from January through November. It opens on ${shortDay(unwrapped.opensOn)}, while the year is still fresh.`
            : unwrapped.state === 'ready' ? `January through November, gathered into one story. Your ${year} Unwrapped is ready to open.` : 'Your year’s story is waiting to be read again.'}
        </span>
      </div>
      {!waiting ? (
        <Link href="/year/unwrapped" className="ih-link relative rounded-full px-5 py-3 text-sm" style={{ background: ACCENT.hi, color: K.bg, boxShadow: `0 0 24px ${ACCENT.base}55` }}>Open {year} Unwrapped <span aria-hidden className="ih-arrow">→</span></Link>
      ) : null}
    </section>
  )
}
