import { auth } from '@clerk/nextjs/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { deriveAstrologicalYearWord } from '@/lib/astrology/year-word'
import { plannerAccessForYear, loadThresholdRow } from '@/lib/threshold/load'
import { todayInNewYork } from '@/lib/threshold/state'
import { preferences, reports } from '@/lib/reflections/repository'
import { hasReflectionAccess } from '@/lib/reflections/service'
import { addDays, unwrappedOpensOn } from '@/lib/reflections/periods'
import { buildStoryFrames } from '@/lib/reflections/story'
import { loadLookBackPreview } from '@/lib/period-review/preview'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { ThresholdFlow, type ThresholdLookBack } from '@/components/threshold/ThresholdFlow'
import type { NatalChart } from '@/types/blueprint'

export const metadata = { title: 'Cross into the new year · Kairos' }

async function loadLookBack(profileId: string, priorYear: number, todayET: string): Promise<ThresholdLookBack> {
  const opensOn = unwrappedOpensOn(priorYear)
  // Yearly Unwrapped (January 1 to November 30) opens on December 1.
  try {
    const yearReport = (await reports(profileId)).find((r) => r.kind === 'year' && r.period_start === `${priorYear}-01-01`)
    if (yearReport?.status === 'ready' && yearReport.content) {
      const frames = buildStoryFrames(yearReport.content, yearReport.analysis, yearReport.sources)
      if (frames.length) return { kind: 'story', frames, observedDays: yearReport.analysis?.observedDays ?? 0 }
    }
    // Open but not prepared yet (or out of date): offer to wrap it here. An 'empty' year,
    // with nothing recorded, is already prepared and falls through to the year so far.
    if (todayET >= opensOn && yearReport?.status !== 'empty') {
      const [settings, access] = await Promise.all([preferences(profileId), hasReflectionAccess(profileId)])
      if (settings.timezone && access) return { kind: 'wrap', year: priorYear, preparing: yearReport?.status === 'generating' }
    }
  } catch (err) {
    console.error('[threshold] year report lookup failed', err instanceof Error ? err.message : err)
  }

  // Otherwise the year so far: what it holds, with no model call.
  const through = [addDays(todayET, -1), addDays(opensOn, -1)].sort()[0]
  if (through < `${priorYear}-01-01`) return { kind: 'none' }
  const chips = await loadLookBackPreview(
    profileId,
    { kind: 'month', periodStart: `${priorYear}-01-01`, periodEnd: through, planYear: priorYear, index: 1 },
    (sources) => ({ ...sources, monthBlueprintTheme: null, quarterBlueprintTheme: null })
  )
  return chips ? { kind: 'preview', chips, through, yearEnded: todayET >= opensOn } : { kind: 'none' }
}

export default async function ThresholdPage() {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  const admin = createAdminSupabase()
  const { data: profile, error } = await admin
    .from('user_profiles')
    .select('id, display_name, birth_date, natal_chart, word_of_year, year_vision, what_to_release, onboarding_completed_at')
    .eq('clerk_user_id', userId)
    .maybeSingle()
  if (error) return <DataUnavailable />
  if (!profile?.onboarding_completed_at) redirect('/onboarding')

  const now = new Date()
  const planYear = getPlannerYearWithOverride(now)
  const priorYear = planYear - 1
  const todayET = todayInNewYork(now)

  const [access, threshold, blueprintsResult, lookBack] = await Promise.all([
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
    loadLookBack(profile.id, priorYear, todayET),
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
  const prior = threshold.row
    ? { word: threshold.row.prior_word, vision: threshold.row.prior_vision, release: threshold.row.prior_release }
    : { word: profile.word_of_year, vision: profile.year_vision, release: profile.what_to_release }
  const astroWord = deriveAstrologicalYearWord({
    birthDate: profile.birth_date,
    natalChart: (profile.natal_chart as NatalChart | null) ?? null,
    planYear,
  })

  return (
    <ThresholdFlow
      planYear={planYear}
      priorYear={priorYear}
      displayName={profile.display_name}
      prior={prior}
      saved={
        threshold.row
          ? { word: threshold.row.word_of_year, vision: threshold.row.year_vision, release: threshold.row.what_to_release }
          : null
      }
      astroWord={astroWord ? { word: astroWord.word, rationale: astroWord.rationale } : null}
      lookBack={lookBack}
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
    />
  )
}
