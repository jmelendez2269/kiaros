import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { SkyCyclesYearList } from '@/components/sky-cycles/SkyCyclesYearList'
import { todayISO } from '@/lib/today/get-today-context'
import { Frame, K, Kicker } from '@/components/almanac'
import { AsideLines, ShareRing, SkyHeader, Stars } from '@/components/insights/HomeParts'
import { dayOfYear, daysInYear } from '@/lib/reviews/year-timeline'
import { QuarterCards } from '@/components/reviews/QuarterCards'
import { ReviewsTimeline } from '@/components/reviews/ReviewsTimeline'
import { YearlyReflectionBanner } from '@/components/reviews/YearlyReflectionBanner'
import { quarterCards } from '@/lib/reviews/quarter-cards'
import { loadYearTimeline, timelineYears } from '@/lib/reviews/load-year-timeline'
import { isPeriodReviewEnabled } from '@/lib/feature-flags'
import { periodReviewPublicFlagEnabled } from '@/lib/period-review/flag'
import { BRAND } from '@/lib/brand'
import { PageHints } from '@/components/tour/PageHints'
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
        lede="Your whole year on one line: every week, month and quarter you can look back on once it ends, the sky you moved through, and your Unwrapped waiting at the end. A stretch with nothing written is still read."
        aside={isThisYear ? (
          <>
            <ShareRing count={dayOfYear(today)} of={daysInYear(year)} size={72} />
            <AsideLines top={`Day ${dayOfYear(today)} of ${daysInYear(year)}`} bottom={`${Math.round((dayOfYear(today) / daysInYear(year)) * 100)}% through ${year}`} />
          </>
        ) : <AsideLines top={String(year)} bottom="A year to look back on" />}
      />

      <PageHints page="reviews" />

      {timeline ? <QuarterCards cards={quarterCards(timeline.quarters, today)} year={year} /> : null}

      {timeline ? (
        <ReviewsTimeline key={`${year}:${initialMonth ?? ''}`} timeline={timeline} initialMonth={initialMonth} />
      ) : (
        <Frame tone="umber" padding={20}>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: K.inkDim }}>
            Your year could not be loaded just now. Please refresh in a moment.
          </p>
        </Frame>
      )}

      {profileId ? (
        <Frame tone="umber" padding={20}>
          <SkyCyclesYearList profileId={profileId} today={today} />
        </Frame>
      ) : null}

      {timeline ? <YearlyReflectionBanner year={year} unwrapped={timeline.unwrapped} /> : null}

      <section aria-label="More ways to look back" className="relative overflow-hidden rounded-2xl p-5 sm:p-6"
        style={{ background: `radial-gradient(70% 90% at 0% 0%, ${ACCENT.base}12, transparent 65%), ${K.bg2}`, border: `1px solid ${ACCENT.base}2a` }}>
        <Stars seed={53} count={20} />
        <div className="relative">
          <Kicker color={ACCENT.hi}>More ways to look back</Kicker>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2" style={{ listStyle: 'none', padding: 0, margin: '16px 0 0' }}>
            {OTHER_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="ih-cta rv-link flex h-full items-center gap-4 rounded-xl px-4 py-3.5"
                  style={{ color: K.ink, background: `${K.bg}88`, border: `1px solid ${K.line}` }}>
                  <span aria-hidden className="grid flex-none place-items-center rounded-full"
                    style={{ width: 38, height: 38, fontFamily: K.fSerif, fontSize: 17, color: ACCENT.hi, background: `radial-gradient(circle, ${ACCENT.base}26, transparent 70%)`, border: `1px solid ${ACCENT.base}44` }}>
                    {link.glyph}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block" style={{ fontFamily: K.fSerif, fontStyle: 'italic', fontSize: 17 }}>{link.label}</span>
                    <span className="block" style={{ fontSize: 13, color: K.inkDim, marginTop: 2, lineHeight: 1.45 }}>{link.hint}</span>
                  </span>
                  <span aria-hidden className="ih-arrow flex-none" style={{ color: ACCENT.hi }}>→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}
