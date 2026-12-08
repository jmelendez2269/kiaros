import Link from 'next/link'
import { FEATURE_TONE, K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { addDays } from '@/lib/sky-cycles/detect'
import { momentsInRange } from '@/lib/forecasts/service'
import { momentWhen } from '@/lib/forecasts/present'
import { momentsForToday } from '@/lib/forecasts/today'
import { formatTimestamp } from '@/lib/forecasts/youtube'

/** This card belongs to the Calendar (see feature-tones.ts). */
const TONE = FEATURE_TONE.year
const ACCENT = FEATURE_ACCENT.year

/**
 * Today: moments in the forecasts a member follows that fall in the coming
 * week, each opening the video at the second it is discussed. Shows nothing
 * when there are none.
 */
export async function ForecastMomentsTodayCard({ profileId, todayDate }: { profileId: string; todayDate: string }) {
  if (!isForecastsEnabled()) return null
  const weekEnd = addDays(todayDate, 6)
  let moments: Awaited<ReturnType<typeof momentsInRange>>
  try {
    moments = momentsForToday(await momentsInRange(profileId, todayDate, weekEnd, 24), todayDate, weekEnd)
  } catch {
    // Today must never fail over an optional card.
    return null
  }
  if (moments.length === 0) return null

  return (
    <section
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 22,
        borderRadius: 16,
        border: `1px solid ${TONE}66`,
        background: `linear-gradient(to right, ${TONE}1a, transparent 70%), ${K.bg2}`,
        color: K.ink,
      }}
    >
      <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, letterSpacing: '0.01em', color: TONE }}>
        From the Calendar &middot; forecasts you follow &middot; this week
      </span>
      <ul style={{ display: 'grid', gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
        {moments.map((moment) => (
          <li key={moment.id}>
            <Link
              href={`/year/forecasts/${moment.forecast.id}?t=${moment.start_seconds}`}
              style={{ display: 'grid', gap: 2, color: K.ink, textDecoration: 'none' }}
            >
              <span style={{ fontFamily: K.fSerif, fontWeight: 500, fontSize: 19, lineHeight: 1.3 }}>
                {moment.title}
                <span style={{ fontFamily: K.fMono, fontSize: 12.5, color: K.inkDim }}> &middot; {momentWhen(moment.period_start, moment.period_end)}</span>
              </span>
              {moment.take ? (
                <span style={{ fontFamily: K.fBody, fontSize: 14, lineHeight: 1.5, color: K.inkDim }}>
                  {moment.forecast.channel_name}&rsquo;s take: {moment.take}
                </span>
              ) : null}
              <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, color: ACCENT.hi }}>
                &#9654; Hear it from {formatTimestamp(moment.start_seconds)} &rarr;
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
