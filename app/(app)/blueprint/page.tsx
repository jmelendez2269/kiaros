import Link from 'next/link'
import { auth, currentUser } from '@clerk/nextjs/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { BlueprintView } from '@/components/blueprint/BlueprintView'
import { StarterBlueprint } from '@/components/onboarding/StarterBlueprint'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { localDateInTimeZone } from '@/lib/journal/entry-sky'
import { getAppProfile, appProfileId } from '@/lib/app/get-app-profile'
import { getAccessWindow } from '@/lib/commerce/get-access-window'
import {
  currentBlueprintRowExists,
  getUpcomingPlanYear,
  loadBlueprintForYear,
  loadCurrentBlueprint,
} from '@/lib/blueprint/load'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import type { Tradition } from '@/types/blueprint'
import { isCalendarDayEnabled } from '@/lib/feature-flags'
import { loadTopics } from '@/lib/forecasts/load-topics'
import { lookAheadWindowAt } from '@/lib/look-ahead/window'
import { TurnOfYearCards } from '@/components/season/TurnOfYearCards'
import { loadSeason } from '@/lib/season/load'
import { blueprintYearAnchors } from '@/lib/blueprint/year-anchors'
import { YearTurningPoints } from '@/components/blueprint/YearTurningPoints'
import { HouseGrid } from '@/components/blueprint/HouseGrid'
import { buildHouseGrid, slowSeriesForYear } from '@/lib/blueprint/house-grid'
import type { NatalChart } from '@/types/blueprint'
import { stelloquyActionsEnabled } from '@/lib/stelloquy-actions/flag'
import { BlueprintActionHistory } from '@/components/blueprint/BlueprintActionHistory'

const TRADITION_LABELS: Record<Tradition, string> = {
  evolutionary: 'Evolutionary Astrology',
  karmic: 'Karmic Astrology',
  psychological: 'Psychological Astrology',
  traditional: 'Traditional / Hellenistic',
  synthesis: 'Synthesis',
}

export default async function BlueprintPage({
  searchParams,
}: {
  searchParams?: Promise<{ year?: string | string[] }>
}) {
  const supabase = await createServerSupabase()
  const currentYear = getPlannerYearWithOverride()
  // December: the year that has rolled but not begun. November: next year,
  // which a yearly member may already have written early (lib/season/turn-of-year.ts).
  const upcomingYear = getUpcomingPlanYear() ?? lookAheadWindowAt().year
  const yearParam = (await searchParams)?.year
  const wantsUpcoming = upcomingYear !== null && String(Array.isArray(yearParam) ? yearParam[0] : yearParam) === String(upcomingYear)

  const { userId } = await auth()
  const [clerkUser, appProfile] = await Promise.all([
    currentUser(),
    userId ? getAppProfile(userId) : Promise.resolve(null),
  ])
  const isAdmin = clerkUser?.publicMetadata?.isAdmin === true
  const appProfileUserId = appProfileId(appProfile)

  // In December the planner year has rolled but today still belongs to the
  // calendar year's Blueprint. Always load the calendar-year (current) one so we
  // know whether an upcoming one exists, and let ?year= switch the view.
  const [currentLoaded, upcomingLoaded, accessWindow, { data: profile }, { data: goalRows }] = await Promise.all([
    appProfileUserId ? loadCurrentBlueprint(appProfileUserId, isAdmin) : Promise.resolve(null),
    appProfileUserId && upcomingYear !== null
      ? loadBlueprintForYear(appProfileUserId, upcomingYear, isAdmin)
      : Promise.resolve(null),
    appProfileUserId ? getAccessWindow(appProfileUserId) : Promise.resolve(null),
    supabase
      .from('user_profiles')
      .select('tradition, house_system, natal_chart, birth_date, planner_lat, planner_lng, planner_tz, birth_lat, birth_lng, birth_tz')
      .maybeSingle(),
    // Active goals, so each house can show the member's own areas that live there.
    supabase
      .from('area_goals')
      .select('title, goal_categories(name)')
      .eq('status', 'active')
      .order('sort_order', { ascending: true }),
  ])

  const loaded = wantsUpcoming && upcomingLoaded ? upcomingLoaded : currentLoaded

  // In December, renewal, the monthly to yearly switch and rewriting the new
  // year live here (in November they are on /look-ahead). Never blocks the page.
  const season =
    appProfileUserId && getUpcomingPlanYear() !== null
      ? await loadSeason(appProfileUserId).catch(() => null)
      : null
  const viewingUpcoming = !!loaded && upcomingLoaded !== null && loaded.planYear === upcomingLoaded.planYear
  const otherYearLink =
    upcomingLoaded && currentLoaded && upcomingLoaded.planYear !== currentLoaded.planYear
      ? viewingUpcoming
        ? { href: '/blueprint', year: currentLoaded.planYear }
        : { href: `/blueprint?year=${upcomingLoaded.planYear}`, year: upcomingLoaded.planYear }
      : null

  const needsRegeneration =
    !!loaded &&
    !!profile &&
    (
      (profile.tradition !== null && loaded.tradition !== profile.tradition) ||
      (profile.house_system !== null && loaded.houseSystem !== profile.house_system)
    )

  const currentTradition = profile?.tradition as Tradition | null
  // The year's eclipses and profection year, calculated from the member's chart, so existing
  // Blueprints show them too. Year-level content, so only with full access to this year.
  const natalChart = profile?.natal_chart && typeof profile.natal_chart === 'object' ? (profile.natal_chart as unknown as NatalChart) : null
  const fullAccess = !loaded?.access || loaded.access.access === 'full'
  const turningPoints = loaded && natalChart && fullAccess ? (() => {
    try {
      return <YearTurningPoints anchors={blueprintYearAnchors(natalChart, (profile?.birth_date as string | null) ?? null, loaded.planYear)} planYear={loaded.planYear} today={new Date().toISOString().slice(0, 10)} />
    } catch (error) {
      console.error('[blueprint] turning points unavailable:', error)
      return null
    }
  })() : null
  // The year by house: slow planets, eclipses and the profection year in each house. Calculated, like the turning points.
  const houseGrid = loaded && natalChart && fullAccess ? (() => {
    try {
      const anchors = blueprintYearAnchors(natalChart, (profile?.birth_date as string | null) ?? null, loaded.planYear)
      const goals = (goalRows ?? []).flatMap((row) => {
        const category = Array.isArray(row.goal_categories) ? row.goal_categories[0] : row.goal_categories
        return category?.name ? [{ title: row.title, areaName: category.name }] : []
      })
      const grid = buildHouseGrid({
        chart: natalChart,
        year: loaded.planYear,
        series: slowSeriesForYear(loaded.planYear),
        eclipses: anchors.eclipses,
        profection: anchors.profection,
        goals,
      })
      return <HouseGrid grid={grid} today={new Date().toISOString().slice(0, 10)} />
    } catch (error) {
      console.error('[blueprint] house grid unavailable:', error)
      return null
    }
  })() : null
  const calendarDayEnabled = isCalendarDayEnabled()

  if (!loaded) {
    // loadCurrentBlueprint() returns null both when nothing was ever
    // generated and when a Blueprint exists but the caller's access
    // capability is 'none' (ACCESS-02) — those need different messaging.
    const rowExists = appProfileUserId ? await currentBlueprintRowExists(appProfileUserId) : false

    if (rowExists) {
      return <StarterBlueprint fallback={
        <div className="shell-panel flex flex-col items-center justify-center space-y-5 py-24 text-center">
          <div className="text-4xl text-bone-muted">✦</div>
          <h1 className="font-serif text-3xl text-bone">Your {currentYear} Blueprint is locked</h1>
          <p className="max-w-sm text-sm leading-relaxed text-bone-muted">
            Your year plan exists, but your current access doesn&apos;t cover it right now.
            Upgrade to reopen it.
          </p>
          <Link
            href="/pricing"
            className="rounded-2xl border border-leather-400/50 bg-leather-500/35 px-5 py-3 text-sm font-semibold text-bone shadow-glow"
          >
            See plans
          </Link>
        </div>
      }/>
    }

    return <StarterBlueprint fallback={
      <div className="shell-panel flex flex-col items-center justify-center space-y-5 py-24 text-center">
        <div className="text-4xl text-bone-muted">✦</div>
        <h1 className="font-serif text-3xl text-bone">No blueprint yet</h1>
        <p className="max-w-sm text-sm leading-relaxed text-bone-muted">
          Your {currentYear} blueprint hasn&apos;t been generated. Complete onboarding to create
          your personalised year plan grounded in your natal chart and real planetary transits.
        </p>
        <Link
          href="/onboarding"
          className="rounded-2xl border border-leather-400/50 bg-leather-500/35 px-5 py-3 text-sm font-semibold text-bone shadow-glow"
        >
          Complete Setup
        </Link>
      </div>
    }/>
  }

  const forecastTopics = await loadTopics(appProfileUserId, `${loaded.planYear}-01-01`, `${loaded.planYear}-12-31`)

  return (
    <>
      <StarterBlueprint ready year={loaded.planYear}/>
      {needsRegeneration && (
        <div className="mx-auto mb-6 max-w-3xl rounded-2xl border border-leather-400/40 bg-leather-500/15 px-5 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-bone">
                {loaded.tradition === null
                  ? 'Tradition-aware readings are now available'
                  : 'Your tradition or house system has changed'}
              </p>
              <p className="text-xs leading-relaxed text-bone-muted">
                {loaded.tradition === null
                  ? `Regenerate your blueprint to weave in your ${currentTradition ? TRADITION_LABELS[currentTradition] : 'chosen tradition'} lens.`
                  : `Regenerate your blueprint to reflect your ${currentTradition ? TRADITION_LABELS[currentTradition] : 'updated'} path.`}
              </p>
            </div>
            <Link
              href="/onboarding/generating"
              className="shrink-0 rounded-xl bg-leather-500/30 px-4 py-2 text-sm font-medium text-bone shadow-glow hover:bg-leather-500/45"
              style={{ border: '1px solid var(--almanac-violet-outline)' }}
            >
              Regenerate
            </Link>
          </div>
        </div>
      )}
      {otherYearLink && (
        <div className="mx-auto mb-6 max-w-3xl rounded-2xl border border-leather-400/40 bg-leather-500/15 px-5 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-bone">
              {viewingUpcoming
                ? `You're reading your ${loaded.planYear} Blueprint. It begins January 1, and ${otherYearLink.year} is still your current year.`
                : `Your ${otherYearLink.year} Blueprint is ready. It begins January 1.`}
            </p>
            <Link
              href={otherYearLink.href}
              className="shrink-0 rounded-xl bg-leather-500/30 px-4 py-2 text-sm font-medium text-bone shadow-glow hover:bg-leather-500/45"
              style={{ border: '1px solid var(--almanac-violet-outline)' }}
            >
              {viewingUpcoming ? `Back to ${otherYearLink.year}` : `Read ${otherYearLink.year}`}
            </Link>
          </div>
        </div>
      )}
      {season && season.year !== null ? (
        <div className="mx-auto mb-6 max-w-3xl">
          <TurnOfYearCards
            year={season.year}
            today={season.today}
            ahead={false}
            canWrite={season.canWrite && season.blueprint?.status !== undefined}
            blueprint={season.blueprint ? { status: season.blueprint.status } : null}
            renewal={season.renewal}
            switchOffer={season.switchOffer}
            mockToday={null}
          />
        </div>
      ) : null}
      {stelloquyActionsEnabled() ? <BlueprintActionHistory planYear={loaded.planYear} /> : null}
      <BlueprintView
        forecastTopics={forecastTopics}
        turningPoints={turningPoints}
        houseGrid={houseGrid}
        printHref={viewingUpcoming ? `/print/blueprint?year=${loaded.planYear}` : '/print/blueprint'}
        key={loaded.planYear}
        today={localDateInTimeZone(new Date(), resolvePlannerLocation(profile).timeZone)}
        blueprint={loaded.blueprint}
        planYear={loaded.planYear}
        accessEndsAt={accessWindow?.endsAt ?? null}
        fullAccessThrough={accessWindow?.fullAccessThrough ?? null}
        accessState={accessWindow?.state ?? null}
        capability={loaded.access}
        calendarDayEnabled={calendarDayEnabled}
      />
    </>
  )
}
