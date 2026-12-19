import { auth } from '@clerk/nextjs/server'
import { Suspense } from 'react'
import { LastTime } from '@/components/insights/LastTime'
import { StudyPrompt } from '@/components/studies/StudyPrompt'
import { ForecastToday } from '@/components/forecasts/ForecastToday'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { separateBackdrop } from '@/lib/insights/load-backdrop'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { FEATURE_TONE, Frame, K, Kicker } from '@/components/almanac'
import { getTodayContext } from '@/lib/today/get-today-context'
import { getShapeOfToday } from '@/lib/today/shape-of-today'
import { SkyBanner } from '@/components/today/SkyBanner'
import { SKY_HEMISPHERE_COOKIE, parseSkyHemisphereChoice, resolveSkyHemisphere } from '@/components/today/sky-moods'
import { ShapeOfTodayCards } from '@/components/today/ShapeOfToday'
import { WeekRibbon } from '@/components/today/WeekRibbon'
import { RightNowCard } from '@/components/today/RightNowCard'
import { SkyNow } from '@/components/today/SkyNow'
import { LineForToday } from '@/components/today/LineForToday'
import { ActiveTransits } from '@/components/today/ActiveTransits'
import { LifeArcRead } from '@/components/today/LifeArcRead'
import { JupiterSeason } from '@/components/today/JupiterSeason'
import { TodayIntention } from '@/components/today/TodayIntention'
import { TodayCheckIn } from '@/components/today/TodayCheckIn'
import { FirstToday, TodayHints } from '@/components/onboarding/FirstToday'
import { loadCheckIn, loadRhythmLine } from '@/lib/today/check-in'
import { overheadMoonAndRetrogrades, writtenUnderTransitLinks } from '@/lib/insights/home'
import { humanizeLunarPhase } from '@/lib/journal/intelligence'
import { EMPTY_CHECK_IN } from '@/lib/today/check-in-options'
import { TodayCurriculum } from '@/components/today/TodayCurriculum'
import { WeekArc } from '@/components/today/WeekArc'
import { PlanChecklist } from '@/components/plan/PlanChecklist'
import { PlanImportModal } from '@/components/plan/PlanImportModal'
import { getActiveTransits } from '@/lib/today/get-active-transits'
import { getJournalStreak } from '@/lib/today/get-journal-streak'
import { getTodayIntention } from '@/lib/today/get-today-intention'
import { getTodayCurriculum } from '@/lib/today/get-today-curriculum'
import { getDueCurriculumSessions } from '@/lib/today/get-due-curriculum-sessions'
import { getSkyNow } from '@/lib/today/get-sky-now'
import { getLifeArc } from '@/lib/today/get-life-arc'
import { getJupiterSeason } from '@/lib/today/get-jupiter-season'
import { getNowEnergyWindows } from '@/lib/today/get-now-energy'
import { getHumanDesignWeather } from '@/lib/today/get-human-design-weather'
import { YearChartShell } from '@/components/year/YearChartShell'
import { DeeperToday } from '@/components/today/DeeperToday'
import { PeriodReviewTodayCards } from '@/components/period-review/PeriodReviewTodayCards'
import { LastWeekTodayCard } from '@/components/reflections/LastWeekTodayCard'
import { ForecastMomentsTodayCard } from '@/components/forecasts/ForecastMomentsTodayCard'
import { TodayJournalMemoryNotice } from '@/components/today/TodayJournalMemoryNotice'
import { TodayReadingFollowUps } from '@/components/today/TodayReadingFollowUps'
import { loadDueFollowUps } from '@/lib/journal/reading-follow-up'
import { createServerSupabase } from '@/lib/supabase/server'
import { SkyCyclesTodayCard } from '@/components/sky-cycles/SkyCyclesTodayCard'
import { SkyTurnMoment } from '@/components/sky-cycles/SkyTurnMoment'
import { loadSkyTurns } from '@/lib/sky-cycles/load'
import { SeasonBand } from '@/components/look-ahead/SeasonBand'
import { loadLookAheadBand } from '@/lib/look-ahead/load'
import { turnsHeadline } from '@/lib/sky-cycles/turns'
import { PeriodReviewAutoOpenManager } from '@/components/period-review/PeriodReviewAutoOpenManager'
import { YearThresholdInvitation } from '@/components/threshold/YearThresholdInvitation'
import { loadThresholdInvitation } from '@/lib/threshold/load'
import { invitationPhase, thresholdStorageKeys, todayInNewYork } from '@/lib/threshold/state'
import { isAlmanacTodayEnabled, isCalendarDayEnabled, isJournalConsentV2Enabled, isReadingImportEnabled } from '@/lib/feature-flags'
import { getAlmanacToday, type AlmanacToday } from '@/lib/today/get-almanac-today'
import { getTodayCorrespondences } from '@/lib/today/get-today-correspondences'
import { periodReviewPublicFlagEnabled } from '@/lib/period-review/flag'
import type { NatalChart, YearEphemeris } from '@/types/blueprint'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import {
  isMockTodayDateAllowed,
  parseMockMoonNudgeParam,
  parseMockTodayDateParam,
  resolveTodayDateISO,
  MOCK_MOON_NUDGE_QUERY_PARAM,
  MOCK_TODAY_QUERY_PARAM,
} from '@/lib/today/mock-today-date'
import { getMoonDayPhaseForLocalDate } from '@/lib/today/moon-day-phase'
import { loadCurrentBlueprint } from '@/lib/blueprint/load'

export default async function TodayPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined> | undefined>
}) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  const admin = createAdminSupabase()

  // Shares the app layout's request-cached lookup, so the page and its layout
  // can never reach opposite verdicts about whether this user has a profile.
  const profileResult = await getAppProfile(userId)
  if (profileResult.status === 'unavailable') return <DataUnavailable />

  // Safety net only — the layout redirects first on a genuinely missing row.
  if (profileResult.status === 'missing') redirect('/onboarding')
  const profile = profileResult.profile
  const supabaseUserId = profile.id

  const accountAgeDays = profile.onboarding_completed_at
    ? (Date.now() - new Date(profile.onboarding_completed_at).getTime()) / 86_400_000
    : 0
  const deeperOpenByDefault = accountAgeDays >= 7

  const params = (await searchParams) ?? {}
  const rawMock =
    typeof params[MOCK_TODAY_QUERY_PARAM] === 'string'
      ? params[MOCK_TODAY_QUERY_PARAM]
      : Array.isArray(params[MOCK_TODAY_QUERY_PARAM])
        ? params[MOCK_TODAY_QUERY_PARAM][0]
        : undefined
  const mockAllowed = isMockTodayDateAllowed()
  const mockToday = mockAllowed ? parseMockTodayDateParam(rawMock) : null
  const rawMockMoonNudge =
    typeof params[MOCK_MOON_NUDGE_QUERY_PARAM] === 'string'
      ? params[MOCK_MOON_NUDGE_QUERY_PARAM]
      : Array.isArray(params[MOCK_MOON_NUDGE_QUERY_PARAM])
        ? params[MOCK_MOON_NUDGE_QUERY_PARAM][0]
        : undefined
  const mockMoonNudgeDone =
    mockAllowed && parseMockMoonNudgeParam(rawMockMoonNudge) === 'done'

  const { data: locationProfile } = await admin
    .from('user_profiles')
    .select('birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz, natal_chart')
    .eq('id', supabaseUserId)
    .maybeSingle()

  const plannerLocation = resolvePlannerLocation(locationProfile)
  const { timeZone } = plannerLocation
  const todayDate = resolveTodayDateISO({ timeZone, mockToday })

  const context = getTodayContext({ dateISO: todayDate, timeZone })
  // Read on its own so a missing column (before migration 0070 runs) can't
  // take the planner location down with it: the sky just falls back.
  const { data: skyProfile, error: skyProfileError } = await admin
    .from('user_profiles')
    .select('sky_hemisphere')
    .eq('id', supabaseUserId)
    .maybeSingle()
  if (skyProfileError) console.warn('[today] sky_hemisphere unavailable', skyProfileError.message)
  const skyHemisphere = resolveSkyHemisphere({
    accountChoice: parseSkyHemisphereChoice(skyProfile?.sky_hemisphere),
    deviceChoice: parseSkyHemisphereChoice((await cookies()).get(SKY_HEMISPHERE_COOKIE)?.value),
    latitude: plannerLocation.lat,
  })
  // Optional: the almanac lines are extras; Today reads the same without them.
  let almanac: AlmanacToday | null = null
  if (isAlmanacTodayEnabled()) {
    try {
      const natalMoon = (locationProfile?.natal_chart as unknown as NatalChart | null)?.moon ?? null
      almanac = getAlmanacToday({
        date: todayDate,
        lat: plannerLocation.lat,
        lng: plannerLocation.lng,
        timeZone,
        weekDates: context.week.map((d) => d.date),
        natalMoonLon: typeof natalMoon?.longitude === 'number' ? natalMoon.longitude : null,
        natalMoonSign: natalMoon?.sign ?? null,
        natalMoonDegree: natalMoon?.degree ?? null,
      })
    } catch (error) {
      console.error('[today] almanac lines unavailable', error)
    }
  }
  const shape = getShapeOfToday({
    moonPhase: context.today.moonPhase,
    moonSign: context.today.moon.sign,
  })
  const [
    checkIn,
    rhythmLine,
    patternRowsRes,
    activeTransits,
    journalStreak,
    intention,
    curriculum,
    skyNow,
    lifeArc,
    jupiterSeason,
    nowEnergyWindows,
    humanDesignWeather,
    todayPlanItemsRes,
    todayCurriculumSessions,
    previousMoonEntry,
    ritualTodayRes,
  ] = await Promise.all([
    // Optional: Today still loads if the check-in cannot be read.
    loadCheckIn(todayDate).catch(() => EMPTY_CHECK_IN),
    // Both optional: Today reads the same without them.
    loadRhythmLine(humanizeLunarPhase(context.today.moonPhase)).catch(() => null),
    admin.from('user_pattern_insights').select('id, pattern_type, pattern_key, sample_size').eq('user_id', supabaseUserId),
    getActiveTransits(todayDate, supabaseUserId),
    getJournalStreak(todayDate, supabaseUserId),
    getTodayIntention(todayDate, supabaseUserId),
    getTodayCurriculum(todayDate, supabaseUserId),
    getSkyNow(todayDate, supabaseUserId, almanac?.moonSign ?? context.today.moon.sign),
    getLifeArc(todayDate, supabaseUserId),
    getJupiterSeason(todayDate, supabaseUserId),
    getNowEnergyWindows(supabaseUserId, todayDate),
    getHumanDesignWeather(supabaseUserId),
    admin
      .from('plan_items')
      .select('id, item_date, title, sort_order, completed_at, created_at, updated_at, user_id, start_minute, duration_minutes, area_goal_id, source')
      .eq('user_id', supabaseUserId)
      .eq('item_date', todayDate)
      .order('sort_order', { ascending: true }),
    getDueCurriculumSessions(supabaseUserId, todayDate),
    admin.from('journal_entries')
      .select('id, title, entry_date')
      .eq('user_id', supabaseUserId)
      .eq('include_in_insights', true)
      .eq('lunar_sign', context.today.moon.sign)
      .lt('entry_date', todayDate)
      .neq('title', '')
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1).maybeSingle(),
    admin
      .from('journal_entries')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', supabaseUserId)
      .eq('entry_date', todayDate)
      .eq('is_ritual', true),
  ])
  // Optional: a day the sky turns opens a short popup once; Today reads the same without it.
  const skyTurns = await loadSkyTurns(supabaseUserId, todayDate, timeZone).catch(() => [])
  // From Nov 1, a band leads into next year's look-ahead; Today reads the same without it.
  const lookAhead = await loadLookAheadBand(supabaseUserId, mockToday).catch(() => null)
  // Optional: readings whose "when do you expect to hear back?" day has come.
  const dueFollowUps = isReadingImportEnabled()
    ? await createServerSupabase()
        .then((supabase) => loadDueFollowUps(supabase, todayDate))
        .catch(() => [])
    : []
  const skyTurnDateLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${todayDate}T12:00:00Z`))
  const todayPlanItems = todayPlanItemsRes.data ?? []
  // Optional: hides itself until the Prismarium feed has synced.
  const ofTheDay = almanac
    ? await getTodayCorrespondences({
        dayRuler: almanac.dayRuler,
        moonSign: almanac.moonSign,
        phase: almanac.phase,
        favouredIntentions: almanac.goodFor.favouredIntentions,
        transitPlanets: activeTransits.status === 'ok' ? activeTransits.current.map((t) => t.planet) : [],
        seed: `${todayDate}:${supabaseUserId}`,
      })
    : []
  // Slow and always-on skies are the backdrop, not something written under: same split as Patterns.
  const { patterns: patternRows } = await separateBackdrop(admin, supabaseUserId, patternRowsRes.data ?? [])

  // Year-at-a-glance grid (same data the Year tab uses): the current
  // blueprint's weeks plus the cached year ephemeris.
  const blueprintLoaded = await loadCurrentBlueprint(supabaseUserId)
  let yearEphemeris: YearEphemeris | null = null
  if (blueprintLoaded) {
    const { data: ephemerisRow } = await admin
      .from('ephemeris_cache')
      .select('data')
      .eq('user_id', supabaseUserId)
      .eq('year', blueprintLoaded.planYear)
      .maybeSingle()
    yearEphemeris = (ephemerisRow?.data as YearEphemeris | null) ?? null
  }

  // Today's stored sky, in the same form journal entries are stamped from.
  const todaySky = yearEphemeris?.days?.find((d) => d.date === todayDate) ?? null

  const currentWeek = blueprintLoaded?.blueprint.weeks.find(
    (w) => w.startDate <= todayDate && todayDate <= w.endDate
  ) ?? null
  const calendarDayEnabled = isCalendarDayEnabled()

  const thresholdInvite = await loadThresholdInvitation(supabaseUserId)
  const thresholdPhase = thresholdInvite
    ? invitationPhase(thresholdInvite.planYear, todayInNewYork())
    : 'closing'
  const periodReviewAutoOpen = periodReviewPublicFlagEnabled() ? (
    <PeriodReviewAutoOpenManager todayDate={todayDate} allowTestParams={mockAllowed} />
  ) : null

  const moonDayPhase = getMoonDayPhaseForLocalDate(todayDate, timeZone)
  const moonDayNudge = moonDayPhase
    ? {
        phase: moonDayPhase,
        localDate: todayDate,
        ritualDone: (ritualTodayRes.count ?? 0) > 0 || mockMoonNudgeDone,
      }
    : null

  return (
    <div
      className="td-page grid gap-5 p-4 sm:p-6 md:p-7"
      style={{
        fontFamily: K.fBody,
        color: K.ink,
        background: K.bg,
        backgroundImage: `radial-gradient(ellipse at top, ${K.stelloBlue}1f 0%, transparent 40%), radial-gradient(ellipse at bottom right, ${K.kairos}14 0%, transparent 50%)`,
        minHeight: '100%',
      }}
    >
      <SkyBanner
        context={context}
        weekTheme={currentWeek?.theme && !/^Week \d+ theme$/i.test(currentWeek.theme) ? currentWeek.theme : 'Today’s sky'}
        humanDesignWeather={humanDesignWeather}
        moonDayNudge={moonDayNudge}
        hemisphere={skyHemisphere}
      />

      <FirstToday consentEnabled={isJournalConsentV2Enabled()} today={todayDate} recurring={patternRows.some(row => row.sample_size >= 3)} />

      {/* Look backs show only for a few days after a period closes, so they lead while they are here. */}
      <PeriodReviewTodayCards todayDate={todayDate} />
      {thresholdInvite ? (
        <YearThresholdInvitation
          planYear={thresholdInvite.planYear}
          priorYear={thresholdInvite.priorYear}
          pending={thresholdInvite.pending}
          phase={thresholdPhase}
          access={thresholdInvite.access}
          storageKeys={thresholdStorageKeys(supabaseUserId, thresholdInvite.planYear, thresholdPhase)}
        >
          {periodReviewAutoOpen}
        </YearThresholdInvitation>
      ) : (
        periodReviewAutoOpen
      )}

      <TodayHints />

      {lookAhead ? <SeasonBand year={lookAhead.year} mockToday={mockToday} /> : null}

      <TodayJournalMemoryNotice profileId={supabaseUserId} />

      <TodayReadingFollowUps items={dueFollowUps} todayISO={todayDate} />

      <SkyCyclesTodayCard profileId={supabaseUserId} todayDate={todayDate} />
      <SkyTurnMoment turns={skyTurns} headline={turnsHeadline(skyTurns)} today={todayDate} dateLabel={skyTurnDateLabel} onToday />

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Left column — you, today: what you set and say. Stacks naturally, no row-height coupling to SkyNow */}
        <div className="td-col flex flex-col gap-4 min-w-0">
          <ColumnHead title="You, today" sub="what you set and say" />
          {/* The intention and the line are one pair: the line answers the intention. */}
          <div className="flex flex-col gap-1.5">
            <TodayIntention result={intention} />
            <LineForToday
              streak={journalStreak}
              intention={intention.status === 'ok' ? intention.data.line : null}
            />
          </div>
          <StudyPrompt today={todayDate} />
          <TodayCheckIn initial={checkIn} rhythm={rhythmLine} />
          <Frame tone="umber" padding={20}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Kicker color={FEATURE_TONE.today}>Today&rsquo;s plan</Kicker>
              <PlanImportModal />
            </div>
            <div style={{ marginTop: 12 }}>
              <PlanChecklist
                date={context.today.date}
                manualItems={todayPlanItems}
                curriculumSessions={todayCurriculumSessions}
                variant="full"
              />
            </div>
          </Frame>
        </div>

        {/* Right column — the sky, today: what is happening */}
        <div className="td-col td-col-right flex flex-col gap-4 min-w-0">
          <ColumnHead title="The sky, today" sub="what’s happening" />
          {skyNow.status === 'ok' ? (
            <SkyNow
              data={skyNow.data}
              moonNote={
                almanac
                  ? {
                      sign: almanac.moonSign,
                      isVoidToday: almanac.voidsToday.length > 0,
                      voidText: almanac.voidsToday.length
                        ? `Void of course ${almanac.voidsToday.map((v) => v.label).join(', ')}`
                        : almanac.nextVoidLabel
                          ? `Not void today · next void ${almanac.nextVoidLabel}`
                          : 'Not void today',
                    }
                  : undefined
              }
            />
          ) : (
            <Frame tone="cocoa" padding={20} stars>
              <Kicker color={FEATURE_TONE.today}>Sky now</Kicker>
              <p
                style={{
                  marginTop: 10,
                  fontFamily: K.fSerif,
                  fontSize: 16,
                  color: K.inkDim,
                  lineHeight: 1.5,
                }}
              >
                Complete your birth chart on the Self screen to see today&rsquo;s sky over your natal
                chart with live aspect lines.
              </p>
            </Frame>
          )}
          <Frame tone="umber" padding={18}>
            <RightNowCard windows={nowEnergyWindows} hours={almanac?.hours} />
          </Frame>
          <Frame tone="umber" padding={22}>
            <ShapeOfTodayCards
              previousMoonEntry={previousMoonEntry.data}
              moonSign={context.today.moon.sign}
              shape={shape}
              isoWeek={context.meta.isoWeek}
              dayOfYear={context.meta.dayOfYear}
              writtenUnder={overheadMoonAndRetrogrades(patternRows, todaySky)}
              goodFor={almanac?.goodFor.tags}
              ofTheDay={ofTheDay}
            />
          </Frame>
          <Suspense fallback={null}>
            <LastTime profileId={supabaseUserId} today={todayDate} clerkId={userId} />
          </Suspense>
          <ActiveTransits data={activeTransits} writtenUnder={writtenUnderTransitLinks(patternRows)} lunarReturn={almanac?.lunarReturn} />
        </div>
      </div>

      {/* The week needs its width: seven days in one strip. */}
      <Frame tone="umber" padding={20} feature="year">
        <WeekRibbon week={context.week} voids={almanac?.weekVoids} nextSabbat={almanac?.nextSabbat} />
      </Frame>

      {/* Looking back, looking ahead, study. Any card that has nothing to show drops out and the rest widen. */}
      <div className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
        <LastWeekTodayCard todayDate={todayDate} profileId={supabaseUserId} />
        <ForecastToday today={todayDate} todayFirst />
        <ForecastMomentsTodayCard todayDate={todayDate} profileId={supabaseUserId} />
        <TodayCurriculum result={curriculum} />
      </div>

      <DeeperToday defaultOpen={deeperOpenByDefault}>
        <div className="grid gap-5">
          {blueprintLoaded ? (
            <Frame tone="umber" padding={20} feature="year">
              <WeekArc
                weeks={blueprintLoaded.blueprint.weeks}
                currentWeekNumber={context.meta.isoWeek}
                calendarDayEnabled={calendarDayEnabled}
              />
            </Frame>
          ) : null}

          {/* Jupiter season — changes ~yearly, sits between the daily and the era */}
          {jupiterSeason.status === 'ok' ? <JupiterSeason data={jupiterSeason} /> : null}

          {blueprintLoaded && yearEphemeris ? (
            <Frame tone="umber" padding={20} feature="year">
              <Kicker color={FEATURE_TONE.year}>The year at a glance</Kicker>
              <div style={{ marginTop: 12 }}>
                <YearChartShell yearEphemeris={yearEphemeris} weeks={blueprintLoaded.blueprint.weeks} />
              </div>
            </Frame>
          ) : null}

          {/* Life arc — Saturn/Uranus/Neptune/Pluto; years-long eras */}
          {lifeArc.status === 'ok' ? <LifeArcRead data={lifeArc} /> : null}
        </div>
      </DeeperToday>
    </div>
  )
}

/** A quiet label over each Today column. */
function ColumnHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="flex items-baseline gap-2.5 px-1">
      <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, letterSpacing: '0.01em', color: K.ink }}>
        {title}
      </span>
      <span style={{ fontFamily: K.fMono, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim }}>{sub}</span>
    </div>
  )
}
