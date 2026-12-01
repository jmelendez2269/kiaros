import { K } from '@/components/almanac'
import { patternGlyph, patternTitle, TYPE_COLOR } from '@/lib/insights/pattern-sky'
import { NEAR_EXACT_ORB, type BackdropSky } from '@/lib/insights/backdrop'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

function countLine(sky: BackdropSky): string {
  const share = sky.count >= sky.of ? `all ${sky.of} entries` : `${sky.count} of ${sky.of} entries`
  if (sky.nearExact === null) return share
  if (sky.nearExact === 0) return `${share} · none near exact`
  return `${share} · ${sky.nearExact} near exact`
}

/**
 * The long sky: slow transits and anything overhead for nearly every entry.
 * It is the weather of the whole stretch, so it sits behind the patterns
 * rather than among them.
 */
export function PatternBackdrop({ backdrop }: { backdrop: BackdropSky[] }) {
  if (backdrop.length === 0) return null
  return (
    <section aria-label="The long sky behind your entries" className="rounded-2xl p-5" style={{ background: K.bg2, border: `1px solid ${K.line}` }}>
      <p className="channel-kicker mb-2" style={{ color: ACCENT.hi }}>The long sky behind your entries</p>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: K.inkDim }}>
        These skies have been overhead for most of what you have written, so they are the backdrop of this stretch rather than a
        pattern in it. Slow planets hold a transit for months; one joins your patterns once you write under it within {NEAR_EXACT_ORB}° of
        exact more than once.
      </p>
      <ul className="mt-4 flex flex-wrap gap-2" style={{ listStyle: 'none', padding: 0 }}>
        {backdrop.map((sky) => (
          <li key={sky.id} className="flex min-w-0 items-center gap-2 rounded-full px-3 py-1.5" style={{ border: `1px solid ${K.line}`, background: K.bg3 }}>
            <span aria-hidden style={{ fontFamily: K.fSerif, color: TYPE_COLOR[sky.type] ?? ACCENT.base }}>{patternGlyph(sky.type, sky.key)}</span>
            <span className="min-w-0 truncate" style={{ fontSize: 13.5, color: K.ink }}>{patternTitle(sky.type, sky.key)}</span>
            <span style={{ fontFamily: K.fMono, fontSize: 9.5, letterSpacing: '0.12em', textTransform: 'uppercase', color: K.inkDim }}>{countLine(sky)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
