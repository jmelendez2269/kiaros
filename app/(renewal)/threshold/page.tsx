import { auth } from '@clerk/nextjs/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { deriveAstrologicalYearWord } from '@/lib/astrology/year-word'
import type { CSSProperties } from 'react'

import { hasOracleAccessNow, plannerAccessForYear, loadThresholdRow } from '@/lib/threshold/load'
import { loadLookBackState, priorIntentionsFor } from '@/lib/threshold/look-back-load'
import { goalItemKey, INTENTION_KEYS, type LookBackItemKey } from '@/lib/threshold/look-back'
import { loadGoalReview } from '@/lib/look-ahead/load'
import type { GoalReview } from '@/lib/look-ahead/goals'
import { isIaOverlaysEnabled, isJournalConsentV2Enabled, isMemoryDefaultsEnabled } from '@/lib/feature-flags'
import { featureAccentVars } from '@/components/almanac/feature-tones'
import { MobileNavOpenProvider } from '@/components/app/MobileNavOpenContext'
import { StelloquyProvider } from '@/components/oracle/StelloquyProvider'
import { StelloquyShell } from '@/components/oracle/StelloquyShell'
import { todayInNewYork } from '@/lib/threshold/state'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { ThresholdFlow } from '@/components/threshold/ThresholdFlow'
import { loadThresholdWrapped } from '@/lib/threshold/load-wrapped'
import type { NatalChart } from '@/types/blueprint'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { journeyForecasts, journeyYearFor } from '@/lib/journey/load'
import { crossingKey } from '@/lib/journey/progress'
import { loadJourney } from '@/lib/journey/progress-store'
import { loadCrossingRecord } from '@/lib/threshold/load-crossing'

export const metadata = { title: 'Cross into the new year · Kairos' }

export default async function ThresholdPage() {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  const admin = createAdminSupabase()
  const { data: profile, error } = await admin
    .from('user_profiles')
    .select('id, display_name, birth_date, natal_chart, planner_tz, word_of_year, year_vision, what_to_release, onboarding_completed_at')
    .eq('clerk_user_id', userId)
    .maybeSingle()
  if (error) return <DataUnavailable />
  if (!profile?.onboarding_completed_at) redirect('/onboarding')

  const now = new Date()
  const planYear = getPlannerYearWithOverride(now)
  const priorYear = planYear - 1
  const todayET = todayInNewYork(now)

  const [access, threshold, blueprintsResult] = await Promise.all([
    plannerAccessForYear(profile.id, planYear, now),
    loadThresholdRow(admin, profile.id, planYear),
    admin
      .from('blueprints')
      .select('status, version')
      .eq('user_id', profile.id)
      .eq('plan_year', planYear)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  if (access === null || blueprintsResult.error) return <DataUnavailable />

  // Access that never reached the closing year either: nothing to look back on here.
  if (!access.covered && !access.lapsed) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="shell-panel max-w-md space-y-4 px-8 py-10 text-center">
          <p className="shell-kicker">{planYear}</p>
          <h1 className="font-serif text-3xl text-bone">Your access doesn&apos;t reach {planYear} yet</h1>
          <p className="text-bone-muted">
            When your access covers {planYear}, you can cross into it from Today.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link href="/pricing" className="rounded-2xl border border-leather-400/50 bg-leather-500/35 px-5 py-2.5 text-sm text-bone hover:bg-leather-500/45">See plans</Link>
            <Link href="/today" className="rounded-2xl border border-white/15 px-5 py-2.5 text-sm text-bone-muted hover:text-bone">Back to Today</Link>
          </div>
        </div>
      </div>
    )
  }

  const latest = blueprintsResult.data as { status: string; version: number } | null
  // On a second pass, the "before" is still last year's intentions, not the ones just set.
  const prior = priorIntentionsFor(threshold.row, profile)

  // The look back: open goals with any answers already given (on Look Ahead in
  // November, or here), and answers and readings for last year's intentions.
  // Only for a member who can cross; a lapsed one unwraps and is pointed to a plan.
  let goalReview: GoalReview = { year: planYear, goals: [], canSave: false }
  if (access.covered) {
    goalReview = await loadGoalReview(profile.id, planYear).catch((err) => {
      console.error('[threshold] goals unavailable', err instanceof Error ? err.message : err)
      return goalReview
    })
  }
  const texts: Partial<Record<LookBackItemKey, string>> = {}
  for (const key of INTENTION_KEYS) if (prior[key]?.trim()) texts[key] = prior[key]!.trim()
  for (const goal of goalReview.goals) texts[goalItemKey(goal.id)] = goal.title.trim()

  const [wrapped, lookBack, hasOracleAccess, progress, record, forecasts] = await Promise.all([
    loadThresholdWrapped(profile, priorYear, prior.word, todayET),
    loadLookBackState(admin, profile.id, planYear, texts),
    hasOracleAccessNow(profile.id, now),
    access.covered ? loadJourney(profile.id, crossingKey(planYear)) : { stored: false, record: null },
    loadCrossingRecord(profile.id, priorYear),
    access.covered ? requireActivePlannerAccess(userId).then((denied) => (denied ? null : journeyForecasts(profile.id, planYear))) : null,
  ])
  const chart = { chart: profile.natal_chart, birthDate: profile.birth_date }
  const sky = access.covered
    ? journeyYearFor({ ...chart, year: planYear, goals: goalReview.goals.filter((g) => g.status === 'active').map((g) => ({ title: g.title, areaName: g.areaName })) })
    : null
  const pastReading = wrapped.wrapped.mode === 'sky' ? journeyYearFor({ ...chart, year: priorYear })?.reading || null : null
  const astroWord = deriveAstrologicalYearWord({
    birthDate: profile.birth_date,
    natalChart: (profile.natal_chart as NatalChart | null) ?? null,
    planYear,
  })

  return (
    <StelloquyProvider
      hasOracleAccess={hasOracleAccess}
      memoryDefaultsCaptureEnabled={isMemoryDefaultsEnabled() && isJournalConsentV2Enabled()}
      sharedConversationEnabled={isIaOverlaysEnabled()}
    >
    <MobileNavOpenProvider>
    <ThresholdFlow
      owner={profile.id}
      name={profile.display_name}
      today={todayET}
      progress={progress}
      record={record}
      pastReading={pastReading}
      sky={sky}
      forecasts={forecasts}
      planYear={planYear}
      priorYear={priorYear}
      prior={prior}
      saved={
        threshold.row
          ? { word: threshold.row.word_of_year, vision: threshold.row.year_vision, release: threshold.row.what_to_release }
          : null
      }
      astroWord={astroWord ? { word: astroWord.word, rationale: astroWord.rationale } : null}
      wrapped={wrapped}
      access={
        access.covered
          ? access.renewal
            ? {
                kind: 'ending',
                currentEndsOn: access.renewal.currentEndsOn,
                newStartsOn: access.renewal.newStartsOn,
                newEndsOn: access.renewal.newEndsOn,
                priceCents: access.renewal.priceCents,
              }
            : { kind: 'covered' }
          : { kind: 'lapsed' }
      }
      blueprint={{
        status: latest ? (latest.status === 'ready' || latest.status === 'generating' || latest.status === 'error' ? latest.status : 'ready') : 'none',
        canRebuild: threshold.available && threshold.row?.blueprint_action !== 'rebuilt',
      }}
      lookBack={{
        answers: lookBack.answers,
        readings: lookBack.readings,
        goals: goalReview.goals,
        canSave: lookBack.available && (goalReview.goals.length === 0 || goalReview.canSave),
      }}
    />
    {/* Talking a look back through opens Stelloquy here, in its own blue, without leaving the crossing. */}
    <div style={{ display: 'contents', ...(featureAccentVars('stelloquy') as CSSProperties) }}>
      <StelloquyShell
        today={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      />
    </div>
    </MobileNavOpenProvider>
    </StelloquyProvider>
  )
}
