import { NewPatterns } from '@/components/insights/NewPatterns'
import { MemoryHome } from '@/components/insights/MemoryHome'
import { HomeHero } from '@/components/insights/HomeParts'
import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { FEATURE_TONE, K } from '@/components/almanac'
import { AddToSkyPanel } from '@/components/insights/AddToSkyPanel'

import { NewMemberSky } from '@/components/insights/NewMemberSky'
import { LastTime } from '@/components/insights/LastTime'

import { SeasonBand } from '@/components/look-ahead/SeasonBand'
import { SkyTurnBand } from '@/components/sky-cycles/SkyTurnBand'
import { SkyTurnMoment } from '@/components/sky-cycles/SkyTurnMoment'
import { TodayIntention } from '@/components/today/TodayIntention'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { requireOracleAccess } from '@/lib/commerce/access'
import { isPeriodReviewEnabled } from '@/lib/feature-flags'

import { loadInsightsHome } from '@/lib/insights/load-home'
import { isSkyBeginning } from '@/lib/insights/new-member-sky'
import { periodReviewPublicFlagEnabled } from '@/lib/period-review/flag'
import { humanizeLunarPhase } from '@/lib/journal/intelligence'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { loadLookAheadBand } from '@/lib/look-ahead/load'
import { loadSkyTurns } from '@/lib/sky-cycles/load'
import { turnsHeadline } from '@/lib/sky-cycles/turns'
import { createServerSupabase } from '@/lib/supabase/server'
import { loadCheckIn, loadRhythmLine } from '@/lib/today/check-in'
import { EMPTY_CHECK_IN } from '@/lib/today/check-in-options'
import { getJournalStreak } from '@/lib/today/get-journal-streak'
import { getTodayContext } from '@/lib/today/get-today-context'
import { getTodayIntention } from '@/lib/today/get-today-intention'
import {
  isMockTodayDateAllowed,
  MOCK_TODAY_QUERY_PARAM,
  parseMockTodayDateParam,
  resolveTodayDateISO,
} from '@/lib/today/mock-today-date'
import { BRAND } from '@/lib/brand'
import { isLifeTimelineEnabled } from '@/lib/life-timeline/flag'

export const metadata = {
  title: `Insights — ${BRAND.product}`,
  description:
    'Your latest look back, the sky you have written under before, and the themes that keep coming up.',
}

export default async function InsightsHomePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const profileResult = await getAppProfile(userId)
  if (profileResult.status !== 'ok') redirect('/today')
  const profileId = profileResult.profile.id

  // The day follows the member's planner timezone, as Today and the check-in do.
  const supabase = await createServerSupabase()
  const { data: locationProfile } = await supabase
    .from('user_profiles')
    .select('birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .maybeSingle()
  const { timeZone } = resolvePlannerLocation(locationProfile)
  // Previews can set ?mockToday=YYYY-MM-DD, as on Today; production ignores it.
  const rawMock = ((await searchParams) ?? {})[MOCK_TODAY_QUERY_PARAM]
  const mockToday = isMockTodayDateAllowed()
    ? parseMockTodayDateParam(Array.isArray(rawMock) ? rawMock[0] : rawMock)
    : null
  const today = resolveTodayDateISO({ timeZone, mockToday })
  const skyToday = getTodayContext({ dateISO: today, timeZone }).today
  const phaseKey = skyToday.moonPhase
  const moonPhase = humanizeLunarPhase(phaseKey)

  const reviewsOn = isPeriodReviewEnabled() && periodReviewPublicFlagEnabled()
  const hasStelloquy = (await requireOracleAccess(userId)) === null
  // Each of the capture parts is optional: the page reads the same without one.
  const [home, checkIn, rhythmLine, journalStreak, intention, turns, lookAhead] = await Promise.all([
    loadInsightsHome(profileId, today, {
      monthLookBacks: reviewsOn,
      mindMap: hasStelloquy,
      patternDates: hasStelloquy,
    }),
    loadCheckIn(today).catch(() => EMPTY_CHECK_IN),
    loadRhythmLine(moonPhase).catch(() => null),
    getJournalStreak(today, profileId).catch(() => 0),
    getTodayIntention(today, profileId).catch(() => ({ status: 'no-blueprint' as const })),
    loadSkyTurns(profileId, today, timeZone).catch(() => []),
    loadLookAheadBand(profileId, mockToday).catch(() => null),
  ])
  const turnsLine = turnsHeadline(turns)
  const dateLabel = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${today}T12:00:00Z`))
  const reviewsHref = reviewsOn ? '/reviews' : '/reflections'
  // Until a first pattern has enough entries behind it, the page draws the sky as it begins.
  const beginning = isSkyBeginning(home.sky.map((p) => p.count))

  return (
    <div
      className="ih-page mx-auto grid grid-cols-1 max-w-6xl gap-5 p-4 sm:p-6 md:p-8"
      style={{ color: K.ink }}
    >
      <HomeHero
        title={beginning ? 'Your sky is just beginning' : 'Your insights'}
        lede={
          beginning
            ? 'Everything you write or check in is stamped with the sky above it. When a few land under the same sky, a pattern forms here. There is no pace to keep.'
            : 'See what keeps coming up in your journal and check-ins.'
        }
        moonPhase={phaseKey}
        moonLabel={moonPhase}
        dateLabel={dateLabel}
      />

      {isLifeTimelineEnabled() ? (
        <p>
          <Link
            href="/insights/timeline"
            className="text-sm underline underline-offset-4"
            style={{ color: FEATURE_TONE.insights }}
          >
            Open the life timeline
          </Link>
        </p>
      ) : null}

      {lookAhead ? <SeasonBand year={lookAhead.year} mockToday={mockToday} /> : null}

      <SkyTurnBand turns={turns} headline={turnsLine} dateLabel={dateLabel} />
      <SkyTurnMoment turns={turns} headline={turnsLine} today={today} dateLabel={dateLabel} />

      <NewPatterns patterns={home.newPatterns} />
      {hasStelloquy && <Suspense fallback={null}>
        <LastTime profileId={profileId} today={today} accessGranted />
      </Suspense>}
      {beginning && <NewMemberSky patterns={home.sky} hasStelloquy={hasStelloquy} />}
      <Suspense
        fallback={
          <Link href="/insights/connections" className="shell-panel p-5">
            Explore connections →
          </Link>
        }
      >
        <MemoryHome
          home={home}
          today={today}
          oracle={hasStelloquy}
          beginning={beginning}
          reviewsHref={reviewsHref}
          phase={moonPhase}
          sign={skyToday.moon.sign}
        />
      </Suspense>
      <AddToSkyPanel
        today={today}
        initial={checkIn}
        rhythm={rhythmLine}
        streak={journalStreak}
        context={home.overhead[0] ? `${home.overhead[0].label} overhead` : `${moonPhase} moon`}
      />
      <section aria-label="Today, in brief" className="grid gap-3">
        <TodayIntention result={intention} />
        <Link
          href="/today"
          className="self-start px-1 text-sm underline underline-offset-4"
          style={{ color: FEATURE_TONE.today }}
        >
          Open Today →
        </Link>
      </section>
    </div>
  )
}
