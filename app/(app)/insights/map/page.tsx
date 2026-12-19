import Link from 'next/link'
import { loadReferences } from '@/lib/forecasts/load'
import { PatternInsights as PatternMemories } from '@/components/insights/PatternMemories'
import { currentUser } from '@clerk/nextjs/server'
import { PatternsUpgradeState } from '@/components/insights/PatternsUpgradeState'
import {
  resolveUserAccess,
  loadOrderSubscriptionMap,
  extractStripeOrderIds,
  type ProductEntitlementRecord,
} from '@/lib/commerce/entitlements'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { createServerSupabase } from '@/lib/supabase/server'
import {
  PatternInsights,
  parseEvidence,
  type PatternRow,
} from '@/components/insights/PatternInsights'
import { JournalHistoryList, type RecentJournalEntry } from '@/components/insights/JournalHistoryList'
import { CaptureHistoryList, type OracleCaptureRow } from '@/components/insights/CaptureHistoryList'
import { InsightsTabs } from '@/components/insights/InsightsTabs'
import { InsightsPollingShell } from '@/components/journal/InsightsPollingShell'
import { DEFAULT_VOICE_KEY, VOICE_PRESETS } from '@/lib/ai/journal-insight-synthesis'
import { BRAND } from '@/lib/brand'
import { PageHints } from '@/components/tour/PageHints'
import { isIaJournalEnabled, isJournalConsentV2Enabled, isMemoryDefaultsEnabled } from '@/lib/feature-flags'
import { redirect } from 'next/navigation'
import { ConsentEmptyState } from '@/components/insights/ConsentEmptyState'
import { CheckInRhythms } from '@/components/insights/CheckInRhythms'
import { loadPatternSkyDays } from '@/lib/insights/load-pattern-sky'
import { separateBackdrop } from '@/lib/insights/load-backdrop'
import { loadOpenedSkies, newPatternCandidates } from '@/lib/insights/pattern-opens'
import { todayISO } from '@/lib/today/get-today-context'
import { K, Kicker } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

export const metadata = {
  title: `Patterns — ${BRAND.product}`,
  description: 'Everything Stelloquy and your journal have noticed — recurring moons, transits, saved entries, saved conversations, and the living mind map.',
}

export default async function PatternsPage({ searchParams }: { searchParams: Promise<{view?: string}> }) {
  const params = await searchParams
  if (isIaJournalEnabled()) {
    redirect(params.view === 'skies' ? '/journal/patterns?view=skies' : '/journal/patterns')
  }

  const supabase = await createServerSupabase()
  const consentV2Enabled = isJournalConsentV2Enabled()
  const memoryDefaultsEnabled = isMemoryDefaultsEnabled() && consentV2Enabled

  const { data: profile } = await supabase.from('user_profiles').select('id').maybeSingle()

  const { data: entitlements } = profile?.id
    ? await supabase
        .from('product_entitlements')
        .select(
          'id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan',
        )
        .eq('user_id', profile.id)
        .neq('status', 'revoked')
    : { data: [] }

  const admin = createAdminSupabase()
  const orderIds = extractStripeOrderIds(entitlements ?? [])
  const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profile?.id })

  const access = resolveUserAccess(
    (entitlements ?? []) as ProductEntitlementRecord[],
    undefined,
    undefined,
    subscriptionMap,
  )

  const clerkUser = await currentUser()
  const isAppAdmin = clerkUser?.publicMetadata?.isAdmin === true

  if (!isAppAdmin && !access.hasOracleAccess) {
    // Names and counts only: the readings and the entries behind them stay with Stelloquy access.
    const { data: teaser } = await supabase
      .from('user_pattern_insights')
      .select('id, pattern_type, pattern_key, sample_size, last_seen')
      .order('sample_size', { ascending: false })
    const { patterns: teaserPatterns } = await separateBackdrop(supabase, profile?.id, teaser ?? [])
    return <PatternsUpgradeState patterns={teaserPatterns.slice(0, 24)} />
  }

  let includedEntriesCountQuery = supabase
    .from('journal_entries')
    .select('id', { count: 'exact', head: true })
  if (consentV2Enabled) {
    includedEntriesCountQuery = includedEntriesCountQuery.eq('include_in_insights', true)
  }

  const [patternsRes, entryCountRes, includedCountRes, settingsRes, entriesRes, oracleCapturesRes] = await Promise.all([
    supabase
      .from('user_pattern_insights')
      .select(
        'id, pattern_type, pattern_key, sample_size, confidence, first_seen, last_seen, summary, evidence, updated_at, ai_summary, ai_summary_voice_label, ai_synthesizing_at',
      )
      .order('sample_size', { ascending: false })
      .order('last_seen', { ascending: false }),
    supabase.from('journal_entries').select('id', { count: 'exact', head: true }),
    includedEntriesCountQuery,
    supabase
      .from('user_settings')
      .select('journal_insight_voice, journal_insight_voice_label')
      .maybeSingle(),
    supabase
      .from('journal_entries')
      .select('id, title, body, entry_date, is_ritual, created_at, oracle_memory, include_in_insights, include_in_stelloquy, memory_pinned, memory_importance, lunar_phase, lunar_sign, transit_context, mood_tag')
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(12),
    supabase
      .from('oracle_captures')
      .select('id, captured_text, source_role, include_in_insights, include_in_planner, thread_messages, tradition, created_at')
      .order('created_at', { ascending: false })
      .limit(12),
  ])

  const [{ patterns, backdrop }, openedSkies] = await Promise.all([
    separateBackdrop(supabase, profile?.id, (patternsRes.data ?? []) as PatternRow[]),
    loadOpenedSkies(supabase, profile?.id),
  ])
  const settingsRow = settingsRes.data
  const journalEntriesCount = entryCountRes.error ? 0 : entryCountRes.count ?? 0
  const includedEntriesCount = includedCountRes.error ? 0 : includedCountRes.count ?? 0
  const recentEntries = (entriesRes.data ?? []) as RecentJournalEntry[]
  const oracleCaptures = (oracleCapturesRes.data ?? []) as OracleCaptureRow[]

  const showEmptyState = consentV2Enabled && includedEntriesCount === 0

  const evidenceEntryIds = Array.from(
    new Set(patterns.flatMap((p) => parseEvidence(p.evidence).map((e) => e.entry_id))),
  )
  const bodyByEntryId = new Map<string, string>()
  if (evidenceEntryIds.length > 0) {
    const { data: entryBodies } = await supabase
      .from('journal_entries')
      .select('id, body')
      .in('id', evidenceEntryIds)
      .eq('include_in_insights', true)
    for (const row of entryBodies ?? []) {
      const id = row.id as unknown as string | null
      const body = (row.body as unknown as string | null) ?? null
      if (id && body) bodyByEntryId.set(id, body)
    }
  }

  const inFlightCount = patterns.filter((p) => Boolean(p.ai_synthesizing_at)).length
  const skyYear = Number(todayISO().slice(0, 4))
  const skyDaysByPatternId = await loadPatternSkyDays(supabase, profile?.id, skyYear, patterns).catch(() => ({}))

  const savedVoiceLabel = settingsRow?.journal_insight_voice_label ?? VOICE_PRESETS[DEFAULT_VOICE_KEY].label

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 md:p-8" style={{ color: K.ink }}>
      <InsightsPollingShell initialInFlight={inFlightCount}>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid max-w-2xl gap-2">
            <Kicker color={ACCENT.hi}>Insights · patterns</Kicker>
            <h1 style={{ margin: 0, fontFamily: K.fSerif, fontWeight: 500, fontSize: 42, lineHeight: 1.08 }}>Everything {BRAND.product} has noticed</h1>
            <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.65, color: K.inkDim }}>
              Observed personal evidence drawn from your entries and captures, not a fixed rule.
            </p>
          </div>
          <div className="flex gap-7">
            {[['Entries on file', journalEntriesCount], ['Patterns', patterns.length]].map(([label, value]) => (
              <div key={label} className="grid gap-1">
                <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 13, letterSpacing: '0.01em', color: K.ink, opacity: 0.8 }}>{label}</span>
                <span style={{ fontFamily: K.fSerif, fontSize: 26, lineHeight: 1 }}>{value}</span>
              </div>
            ))}
          </div>
        </header>

        <PageHints page="patterns" />

        <InsightsTabs
          counts={{
            patterns: patterns.length,
            journal: recentEntries.length,
            captures: oracleCaptures.length,
          }}
          patterns={
            showEmptyState ? (
              <ConsentEmptyState variant="patterns" />
            ) : (
              <>
        <Link className="inline-block py-3 text-sm text-moss-200" href={params.view === "skies" ? "/insights/map" : "/insights/map?view=skies"}>{params.view === "skies" ? "Explore memories" : "Sky view and readings"}</Link>
        {params.view === "skies" ? (<PatternInsights
                patterns={patterns}
                bodyByEntryId={bodyByEntryId}
                journalEntriesCount={journalEntriesCount}
                voiceLabel={savedVoiceLabel}
                skyYear={skyYear}
                skyDaysByPatternId={skyDaysByPatternId}
                backdrop={backdrop}
                newPatterns={newPatternCandidates(patterns, openedSkies)}
              />) : <PatternMemories references={await loadReferences()} patterns={patterns} journalEntriesCount={journalEntriesCount} voiceLabel={savedVoiceLabel} backdrop={backdrop} />}
      </>
            )
          }
          journal={
            <section className="space-y-2">
              <header className="max-w-2xl space-y-2">
                <h2 className="font-display text-[1.4rem] text-bone">Your saved reflections</h2>
                <p className="shell-prose text-sm">
                  Revisit past entries, rituals, and timing-window notes in one place.
                </p>
              </header>
              <JournalHistoryList
                entries={recentEntries}
                consentV2Enabled={consentV2Enabled}
                hasOracleAccess={isAppAdmin || access.hasOracleAccess}
                simplifiedMemoryUi={memoryDefaultsEnabled}
              />
            </section>
          }
          captures={
            <section className="space-y-2">
              <header className="max-w-2xl space-y-2">
                <h2 className="font-display text-[1.4rem] text-bone">Conversation fragments</h2>
                <p className="shell-prose text-sm">
                  Highlighted Stelloquy moments and saved full threads. Anything marked for insights is included in
                  future Stelloquy context — and saved threads can be reopened to read the whole conversation.
                </p>
              </header>
              <CaptureHistoryList
                captures={oracleCaptures}
                memoryDefaultsEnabled={memoryDefaultsEnabled}
              />
            </section>
          }
        />
        <CheckInRhythms />
      </InsightsPollingShell>
    </div>
  )
}
