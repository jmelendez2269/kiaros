import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { SkyCyclesYearList } from '@/components/sky-cycles/SkyCyclesYearList'
import { todayISO } from '@/lib/today/get-today-context'
import { Frame, K, Kicker } from '@/components/almanac'
import { AsideLines, ShareRing, SkyHeader, Stars } from '@/components/insights/HomeParts'
import { dayOfYear, daysInYear } from '@/lib/reviews/year-timeline'
import { ReviewsTimeline } from '@/components/reviews/ReviewsTimeline'
import { loadYearTimeline, timelineYears } from '@/lib/reviews/load-year-timeline'
import { isCalendarDayEnabled, isIaJournalEnabled, isPeriodReviewEnabled } from '@/lib/feature-flags'
import { periodReviewPublicFlagEnabled } from '@/lib/period-review/flag'
import { BRAND } from '@/lib/brand'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

export const metadata = {
  title: `Reviews — ${BRAND.product}`,
  description: 'Look back on each week, month and quarter: the sky, your plans, and your own words.',
}

const OTHER_LINKS = [
  {
    href: '/year?view=review',
    glyph: '◔',
    label: 'Quarterly check-ins',
    hint: 'your own wins, challenges and pivots, quarter by quarter',
  },
  {
    href: '/year/unwrapped',
    glyph: '✦',
    label: 'Yearly Unwrapped',
    hint: 'the story of your whole year',
  },
  {
    href: '/reflections?kind=week',
    glyph: '☽',
    label: 'Weekly reflections',
    hint: 'every week since you joined, read from the sky and whatever you shared',
  },
  {
    href: '/reflections',
    glyph: '❍',
    label: 'Monthly and quarterly reflections',
    hint: 'the longer written reflections, with space for your own perspective',
  },
] as const

/**
 * Insights > Reviews: one place to open any month or quarter look back,
 * instead of waiting for the Today card in the week after a period ends.
 */
export default async function ReviewsPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined> | undefined>
}) {
  // The chips open the review modal, which only mounts with the public flag.
  if (!isPeriodReviewEnabled() || !periodReviewPublicFlagEnabled()) redirect('/reflections')

  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const profileResult = await getAppProfile(userId)
  const profileId = profileResult.status === 'ok' ? profileResult.profile.id : null

  const today = todayISO()
  const params = (await searchParams) ?? {}
  const rawYear = Number(Array.isArray(params.year) ? params.year[0] : params.year)
  const years = profileId ? await timelineYears(profileId, today) : [Number(today.slice(0, 4))]
  const year = years.includes(rawYear) ? rawYear : years[years.length - 1]
  // ?month=1..12 opens the timeline on that month, e.g. from a pattern or a star on the Mind map.
  const rawMonth = Number(Array.isArray(params.month) ? params.month[0] : params.month)
  const initialMonth = Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : undefined
  const isThisYear = today.slice(0, 4) === String(year)
  const timeline = profileId ? await loadYearTimeline(profileId, year, today, years).catch((error) => {
    console.error('[reviews] year timeline unavailable:', error)
    return null
  }) : null

  return (
    <div className="ih-page mx-auto grid max-w-6xl gap-5 p-4 sm:p-6 md:p-8" style={{ color: K.ink }}>
      <SkyHeader
        title="Reviews"
        lede="Every week, month and quarter you can look back on once it ends, with the sky you moved through. A stretch with nothing written is still read."
        aside={isThisYear ? (
          <>
            <ShareRing count={dayOfYear(today)} of={daysInYear(year)} size={72} />
            <AsideLines top={`Day ${dayOfYear(today)} of ${daysInYear(year)}`} bottom={`${Math.round((dayOfYear(today) / daysInYear(year)) * 100)}% through ${year}`} />
          </>
        ) : <AsideLines top={String(year)} bottom="A year to look back on" />}
      />

      {timeline ? (
        <ReviewsTimeline key={`${year}:${initialMonth ?? ''}`} timeline={timeline} initialMonth={initialMonth}
          skyCycles={profileId ? <SkyCyclesYearList profileId={profileId} today={today} /> : undefined} />
      ) : (
        <>
          <Frame tone="umber" padding={20}>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: K.inkDim }}>
              Your year could not be loaded just now. Please refresh in a moment.
            </p>
          </Frame>
          {profileId ? (
            <Frame tone="umber" padding={20}>
              <SkyCyclesYearList profileId={profileId} today={today} />
            </Frame>
          ) : null}
        </>
      )}

      {/* The shared section tabs hold these links unless an older layout is on. */}
      {isCalendarDayEnabled() || isIaJournalEnabled() ? (
      <section aria-label="More ways to look back" className="relative overflow-hidden rounded-2xl p-4 sm:p-5"
        style={{ background: `radial-gradient(70% 90% at 0% 0%, ${ACCENT.base}12, transparent 65%), ${K.bg2}`, border: `1px solid ${ACCENT.base}2a` }}>
        <Stars seed={53} count={20} />
        <div className="relative">
          <Kicker color={ACCENT.hi}>More ways to look back</Kicker>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
            {OTHER_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="ih-cta rv-link flex h-full items-center gap-3 rounded-xl px-3 py-2.5"
                  style={{ color: K.ink, background: `hsl(var(--stone-950) / 0.53)`, border: `1px solid ${K.line}` }}>
                  <span aria-hidden className="grid flex-none place-items-center rounded-full"
                    style={{ width: 32, height: 32, fontFamily: K.fSerif, fontSize: 15, color: ACCENT.hi, background: `radial-gradient(circle, ${ACCENT.base}26, transparent 70%)`, border: `1px solid ${ACCENT.base}44` }}>
                    {link.glyph}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block" style={{ fontFamily: K.fSerif, fontSize: 15.5 }}>{link.label}</span>
                    <span className="block line-clamp-2" style={{ fontSize: 12, color: K.inkDim, marginTop: 1, lineHeight: 1.4 }}>{link.hint}</span>
                  </span>
                  <span aria-hidden className="ih-arrow flex-none" style={{ color: ACCENT.hi }}>→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      ) : null}
    </div>
  )
}
