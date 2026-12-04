import { K } from '@/components/almanac'
import { patternGlyph, patternTitle, TYPE_COLOR } from '@/lib/insights/pattern-sky'
import { NEAR_EXACT_ORB, type BackdropSky } from '@/lib/insights/backdrop'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

function shareLine(sky: BackdropSky): string {
  return sky.count >= sky.of ? `All ${sky.of} entries` : `${sky.count} of ${sky.of} entries`
}

function nearLine(sky: BackdropSky): string | null {
  if (sky.nearExact === null) return null
  if (sky.nearExact === 0) return 'None near exact yet'
  return `${sky.nearExact} near exact`
}

/** Seeded so the faint stars behind the band never shift between renders. */
function faintStars(count: number) {
  let h = 11
  const rand = () => ((h = (h * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: count }, () => ({ x: rand() * 100, y: rand() * 100, r: rand() * 0.9 + 0.3, t: rand() }))
}

/**
 * One backdrop sky as a slow body: a ring that fills with the share of
 * entries written under it, the glyph glowing at its centre, and a mote
 * that circles the ring very slowly, as slow planets do.
 */
function BackdropOrb({ sky, delay }: { sky: BackdropSky; delay: number }) {
  const color = TYPE_COLOR[sky.type] ?? ACCENT.base
  const share = sky.of > 0 ? Math.min(1, sky.count / sky.of) : 0
  const glyph = patternGlyph(sky.type, sky.key)
  // A transit's glyph is three symbols; keep it inside the ring.
  const glyphSize = [...glyph.replace(/\s/g, '')].length > 2 ? 13.5 : 20
  return (
    <svg viewBox="0 0 64 64" width={64} height={64} aria-hidden style={{ flex: 'none', overflow: 'visible' }}>
      <circle cx={32} cy={32} r={22} fill={color} opacity={0.12} className="lb-breathe" style={{ animationDelay: `${delay}s` }} />
      <circle cx={32} cy={32} r={26} fill="none" stroke={K.line} strokeWidth={1.5} />
      <circle cx={32} cy={32} r={26} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" pathLength={100}
        strokeDasharray={`${(share * 100).toFixed(1)} 100`} transform="rotate(-90 32 32)" className="lb-fill"
        style={{ animationDelay: `${delay + 0.2}s`, ['--lb-share' as string]: (share * 100).toFixed(1) }} />
      <g className="lb-orbit" style={{ animationDelay: `${-delay * 9}s` }}>
        <circle cx={32} cy={6} r={1.8} fill={K.ink} opacity={0.85} />
      </g>
      <text x={32} y={33} textAnchor="middle" dominantBaseline="middle" fontFamily={K.fSerif} fontSize={glyphSize} fill={color}>
        {glyph}
      </text>
    </svg>
  )
}

/**
 * The long sky: slow transits and anything overhead for nearly every entry.
 * It is the weather of the whole stretch, so it sits behind the patterns
 * rather than among them, and stays closed until asked for. All motion stops
 * under reduced motion.
 */
export function PatternBackdrop({ backdrop }: { backdrop: BackdropSky[] }) {
  if (backdrop.length === 0) return null
  const preview = backdrop.slice(0, 3).map((sky) => patternTitle(sky.type, sky.key)).join(' · ')
  const more = backdrop.length - 3
  return (
    <details aria-label="The long sky behind your entries" className="lb-band group relative overflow-hidden rounded-2xl"
      style={{
        background: `radial-gradient(120% 70% at 50% 120%, ${ACCENT.deeper}2e, transparent 60%), radial-gradient(50% 60% at 90% 0%, #2f5e9a1f, transparent 70%), linear-gradient(180deg, ${K.bg} 0%, ${K.bg2} 100%)`,
        border: `1px solid ${K.line}`,
      }}>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {faintStars(46).map((s, i) => (
          <span key={i} className={i % 2 ? 'lb-twinkle absolute rounded-full' : 'absolute rounded-full'}
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r * 1.6, height: s.r * 1.6, background: K.ink, opacity: 0.3, animationDelay: i % 2 ? `${(s.t * 7).toFixed(2)}s` : undefined }} />
        ))}
      </div>
      <div aria-hidden className="lb-horizon pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${ACCENT.base}88, transparent)` }} />

      <summary className="relative flex cursor-pointer list-none items-center gap-4 p-5 sm:px-7 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <p className="channel-kicker mb-1.5" style={{ color: ACCENT.hi }}>The long sky behind your entries</p>
          <h3 style={{ margin: 0, fontFamily: K.fSerif, fontWeight: 500, fontSize: 22, lineHeight: 1.2, color: K.ink }}>
            The weather of this whole stretch
          </h3>
          <p className="mt-1.5 truncate group-open:hidden" style={{ fontSize: 13, lineHeight: 1.5, color: K.inkDim }}>
            {preview}{more > 0 ? ` · and ${more} more` : ''}
          </p>
        </div>
        <span className="shrink-0 rounded-full px-2.5 py-0.5" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim, border: `1px solid ${K.line}` }}>
          {backdrop.length} {backdrop.length === 1 ? 'sky' : 'skies'}
        </span>
        <span aria-hidden="true" className="shrink-0 text-bone-muted/60 transition-transform duration-300 group-open:rotate-90">›</span>
      </summary>

      <div className="relative px-5 pb-6 sm:px-7">
        <p className="max-w-2xl" style={{ fontSize: 14, lineHeight: 1.7, color: K.inkDim }}>
          These skies have been overhead for most of what you have written, so they are the backdrop of this stretch rather than a
          pattern in it. Slow planets hold a transit for months; one joins your patterns once you write under it within {NEAR_EXACT_ORB}° of
          exact more than once.
        </p>

        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" style={{ listStyle: 'none', padding: 0 }}>
          {backdrop.map((sky, i) => {
            const near = nearLine(sky)
            const delay = i * 0.12
            return (
              <li key={sky.id} className="lb-card flex min-w-0 items-center gap-4 rounded-xl px-4 py-3"
                style={{ animationDelay: `${delay}s`, background: `hsl(var(--stone-850) / 0.8)`, border: `1px solid ${K.line}` }}>
                <BackdropOrb sky={sky} delay={delay} />
                <div className="min-w-0">
                  <p style={{ margin: 0, fontFamily: K.fSerif, fontSize: 17, lineHeight: 1.25, color: K.ink }}>
                    {patternTitle(sky.type, sky.key)}
                  </p>
                  <p style={{ margin: '4px 0 0', fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim }}>
                    {shareLine(sky)}
                  </p>
                  {near ? (
                    <p style={{ margin: '2px 0 0', fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim, opacity: 0.8 }}>
                      {near}
                    </p>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </details>
  )
}
