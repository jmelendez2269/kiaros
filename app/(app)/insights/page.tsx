import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { FEATURE_TONE, K } from '@/components/almanac'
import { AddToSkyPanel } from '@/components/insights/AddToSkyPanel'
import { BrightStar, GlyphBadge, HomeCard, HomeHero, LookBackRow, MoonDisc, ShareRing } from '@/components/insights/HomeParts'
import { NewMemberSky } from '@/components/insights/NewMemberSky'
import { NewPatterns } from '@/components/insights/NewPatterns'
import { PatternConstellations } from '@/components/insights/PatternSky'
import { SeasonBand } from '@/components/look-ahead/SeasonBand'
import { SkyTurnBand } from '@/components/sky-cycles/SkyTurnBand'
import { SkyTurnMoment } from '@/components/sky-cycles/SkyTurnMoment'
import { TodayIntention } from '@/components/today/TodayIntention'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { requireOracleAccess } from '@/lib/commerce/access'
import { isPeriodReviewEnabled } from '@/lib/feature-flags'
import { timesWritten } from '@/lib/insights/home'
import { loadInsightsHome, type InsightsHome } from '@/lib/insights/load-home'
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
import { PageHints } from '@/components/tour/PageHints'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

export const metadata = {
  title: `Insights — ${BRAND.product}`,
  description: 'Your latest look back, the sky you have written under before, and the themes that keep coming up.',
}

const serif = { fontFamily: K.fSerif, fontWeight: 500 } as const
const dim = { fontSize: 14, lineHeight: 1.65, color: K.inkDim } as const

/** Insights home: the first page a member sees. The pattern sky, a place to add to it, then the look backs, Patterns and the Mind map. */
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
  const phaseKey = getTodayContext({ dateISO: today, timeZone }).today.moonPhase
  const moonPhase = humanizeLunarPhase(phaseKey)

  const reviewsOn = isPeriodReviewEnabled() && periodReviewPublicFlagEnabled()
  const hasStelloquy = (await requireOracleAccess(userId)) === null
  // Each of the capture parts is optional: the page reads the same without one.
  const [home, checkIn, rhythmLine, journalStreak, intention, turns, lookAhead] = await Promise.all([
    loadInsightsHome(profileId, today, { monthLookBacks: reviewsOn, mindMap: hasStelloquy, patternDates: hasStelloquy }),
    loadCheckIn(today).catch(() => EMPTY_CHECK_IN),
    loadRhythmLine(moonPhase).catch(() => null),
    getJournalStreak(today, profileId).catch(() => 0),
    getTodayIntention(today, profileId).catch(() => ({ status: 'no-blueprint' as const })),
    loadSkyTurns(profileId, today, timeZone).catch(() => []),
    loadLookAheadBand(profileId, mockToday).catch(() => null),
  ])
  const turnsLine = turnsHeadline(turns)
  const dateLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${today}T12:00:00Z`))
  const reviewsHref = reviewsOn ? '/reviews' : '/reflections'
  // Until a first pattern has enough entries behind it, the page draws the sky as it begins.
  const beginning = isSkyBeginning(home.sky.map((p) => p.count))

  return (
    <div className="ih-page mx-auto grid max-w-6xl gap-5 p-4 sm:p-6 md:p-8" style={{ color: K.ink }}>
      <HomeHero
        title={beginning ? 'Your sky is just beginning' : 'What has been moving'}
        lede={beginning
          ? 'Everything you write or check in is stamped with the sky above it. When a few land under the same sky, a pattern forms here. There is no pace to keep.'
          : 'The skies you keep writing under, your latest look back, and the themes that keep coming up. Each one opens onto the fuller picture.'}
        moonPhase={phaseKey}
        moonLabel={moonPhase}
        dateLabel={dateLabel}
      />

      <PageHints page="insights" />

      <NewPatterns patterns={home.newPatterns} />

      {lookAhead ? <SeasonBand year={lookAhead.year} mockToday={mockToday} /> : null}

      <SkyTurnBand turns={turns} headline={turnsLine} dateLabel={dateLabel} />
      <SkyTurnMoment turns={turns} headline={turnsLine} today={today} dateLabel={dateLabel} />

      {beginning ? (
        <NewMemberSky patterns={home.sky} hasStelloquy={hasStelloquy} />
      ) : (
        <section aria-label="Your patterns" className="grid gap-3">
          <PatternConstellations patterns={home.sky} hrefBase="/insights/map" />
          <div className="flex flex-wrap items-baseline justify-between gap-3 px-1">
            <p style={{ ...serif, margin: 0, fontSize: 19, lineHeight: 1.35 }}>
              {home.sky.length === 1 ? 'One sky you have written under more than once.' : `${home.sky.length} skies you have written under more than once.`} Each star is one entry.
            </p>
            <Link href="/insights/map" className="ih-link inline-flex items-center gap-1.5 text-sm" style={{ color: ACCENT.hi }}>
              Open Patterns <span aria-hidden className="ih-arrow">→</span>
            </Link>
          </div>
        </section>
      )}

      <AddToSkyPanel
        initial={checkIn}
        rhythm={rhythmLine}
        streak={journalStreak}
        context={home.overhead[0] ? `${home.overhead[0].label} overhead` : `${moonPhase} moon`}
      />

      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <HomeCard kicker="Your latest look backs" icon={<span style={{ fontFamily: K.fSerif, fontSize: 17 }}>☾</span>} href={reviewsHref} cta="See your whole year" seed={11}>
          {home.week ? <LookBackRow title="Last week" label={home.week.label} line={home.week.line} href={home.week.href} /> : null}
          {home.month ? <LookBackRow title="Last month" label={home.month.label} line={home.month.line} href={home.month.href} /> : null}
          {!home.week && !home.month ? <p style={dim}>Your first look back arrives when your first full week ends.</p> : null}
        </HomeCard>

        <div className="grid gap-5">
          <HomeCard kicker="Overhead today" icon={<MoonDisc phase={phaseKey} size={26} />} href="/insights/map" cta={home.patternCount ? 'Open Patterns' : 'About Patterns'} delay={0.1} seed={23}>
            {home.overhead.length ? (
              <>
                <p style={dim}>Skies in the air today that you have written under before.</p>
                <ul className="grid gap-2.5" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {home.overhead.map((p, i) => (
                    <li key={p.label} className="ih-item flex items-center gap-3 rounded-xl px-3 py-2"
                      style={{ animationDelay: `${(0.25 + i * 0.08).toFixed(2)}s`, background: `hsl(var(--stone-950) / 0.4)`, border: `1px solid ${K.line}` }}>
                      <GlyphBadge glyph={p.glyph} />
                      <span className="min-w-0 flex-1" style={{ ...serif, fontSize: 18, lineHeight: 1.25 }}>{p.label}</span>
                      <span className="flex-none rounded-full px-2.5 py-0.5" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim, border: `1px solid ${K.line}` }}>
                        {timesWritten(p.entries)}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : home.strongest ? (
              <p style={dim}>
                None of the skies you have written under is overhead today. The one you have returned to most is{' '}
                <span style={{ color: K.ink }}>{home.strongest.label}</span>, {timesWritten(home.strongest.entries)}.
              </p>
            ) : (
              <p style={dim}>
                Every journal entry is stamped with the sky above it. Once a few have landed under the same sky, it shows here whenever that sky comes round.
              </p>
            )}
          </HomeCard>

          {hasStelloquy ? (
            <HomeCard kicker="Brightest star" icon={<span style={{ fontSize: 14 }}>✦</span>} href="/insights/mind-map" cta="Open your Mind map" delay={0.2} seed={41}>
              {home.star ? (
                <div className="flex items-center gap-4">
                  <BrightStar size={48} />
                  <div className="min-w-0 flex-1">
                    <p style={{ ...serif, margin: 0, fontSize: 26, lineHeight: 1.15 }}>{home.star.label}</p>
                    <p style={{ ...dim, margin: '4px 0 0' }}>
                      In {home.star.count} of your {home.star.of} saved {BRAND.oracle} conversations, more than any other theme.
                    </p>
                  </div>
                  <ShareRing count={home.star.count} of={home.star.of} />
                </div>
              ) : (
                <div className="flex items-center gap-4">
                  <BrightStar size={40} />
                  <p style={{ ...dim, margin: 0 }}>Save a moment from a {BRAND.oracle} conversation and its themes begin to chart here as stars.</p>
                </div>
              )}
            </HomeCard>
          ) : null}
        </div>
      </div>

      <section aria-label="Today, in brief" className="grid gap-3">
        <TodayIntention result={intention} />
        <Link href="/today" className="self-start px-1 text-sm underline underline-offset-4" style={{ color: FEATURE_TONE.today }}>
          Open Today →
        </Link>
      </section>
    </div>
  )
}
