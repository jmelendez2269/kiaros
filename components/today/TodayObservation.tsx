import Link from 'next/link'
import { FEATURE_TONE, Frame, K, Kicker } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import type { TodayObservation as Observation } from '@/lib/today/observation'

/** The single observation at the top of Today. Memories wear the Insights colour. */
export function TodayObservation({ observation }: { observation: Observation }) {
  const feature = observation.remembered ? 'insights' : 'today'
  return (
    <Frame tone="umber" padding={22} feature={feature}>
      <Kicker color={FEATURE_TONE[feature]} opacity={1}>
        {observation.remembered ? 'Something to remember' : 'Something to notice'}
      </Kicker>
      <h2 className="mt-2 [overflow-wrap:anywhere]" style={{ fontFamily: K.fSerif, fontSize: 27, color: K.ink, lineHeight: 1.25, textWrap: 'balance' }}>
        {observation.title}
      </h2>
      <p className="mt-2.5 [overflow-wrap:anywhere]" style={{ fontSize: 15.5, color: K.inkDim, lineHeight: 1.55 }}>
        {observation.detail}
      </p>
      {observation.note || observation.link ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-almanac-line pt-2">
          {observation.note ? (
            <span className="py-2" style={{ fontFamily: K.fMono, fontSize: 12.5, color: K.inkDim }}>{observation.note}</span>
          ) : null}
          {observation.link ? (
            <Link href={observation.link.href} className="ml-auto inline-flex min-h-11 items-center" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 13, color: FEATURE_ACCENT[feature].hi }}>
              {observation.link.label} →
            </Link>
          ) : null}
        </div>
      ) : null}
    </Frame>
  )
}
