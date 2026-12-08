import 'server-only'

import { currentUser } from '@clerk/nextjs/server'
import {
  resolveUserAccess,
  loadOrderSubscriptionMap,
  extractStripeOrderIds,
  type ProductEntitlementRecord,
} from '@/lib/commerce/entitlements'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { createServerSupabase } from '@/lib/supabase/server'
import { FEATURED_EVIDENCE_SHOWN, parseEvidence, selectFeatured, type PatternRow } from '@/components/insights/PatternInsights'
import type { OracleCaptureRow } from '@/components/insights/CaptureHistoryList'
import { DEFAULT_VOICE_KEY, VOICE_PRESETS } from '@/lib/ai/journal-insight-synthesis'
import { isJournalConsentV2Enabled, isMemoryDefaultsEnabled } from '@/lib/feature-flags'
import { loadPatternSkyDays } from '@/lib/insights/load-pattern-sky'
import { loadOpenedSkies, newPatternCandidates } from '@/lib/insights/pattern-opens'
import type { NewPatternCandidate } from '@/lib/insights/opened-patterns'
import { separateBackdrop } from '@/lib/insights/load-backdrop'
import type { BackdropSky } from '@/lib/insights/backdrop'
import { todayISO } from '@/lib/today/get-today-context'

export type PatternsPageData = {
  /** Established patterns not yet opened on any device. */
  newPatterns: NewPatternCandidate[]
  isAppAdmin: boolean
  hasOracleAccess: boolean
  consentV2Enabled: boolean
  memoryDefaultsEnabled: boolean
  patterns: PatternRow[]
  /** Slow and always-on skies, kept out of the patterns. */
  backdrop: BackdropSky[]
  journalEntriesCount: number
  includedEntriesCount: number
  oracleCaptures: OracleCaptureRow[]
  showEmptyState: boolean
  bodyByEntryId: Map<string, string>
  inFlightCount: number
  savedVoiceLabel: string
  /** The year the pattern strips show. */
  skyYear: number
  /** Per pattern id: dates in skyYear when that sky was overhead. */
  skyDaysByPatternId: Record<string, string[]>
}

export async function loadPatternsPageData(options: { captures?: boolean } = {}): Promise<PatternsPageData> {
  const supabase = await createServerSupabase()
  const consentV2Enabled = isJournalConsentV2Enabled()
  const memoryDefaultsEnabled = isMemoryDefaultsEnabled() && consentV2Enabled

  // Everything that doesn't depend on anything else starts now, so the page
  // waits for the slowest read rather than the sum of them.
  const profilePromise = supabase.from('user_profiles').select('id').maybeSingle()
  const clerkPromise = currentUser().catch(() => null)

  const accessPromise = (async () => {
    const { data: profile } = await profilePromise
    if (!profile?.id) return resolveUserAccess([], undefined, undefined, undefined)
    const { data: entitlements } = await supabase
      .from('product_entitlements')
      .select(
        'id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan',
      )
      .eq('user_id', profile.id)
      .neq('status', 'revoked')
    const admin = createAdminSupabase()
    const orderIds = extractStripeOrderIds(entitlements ?? [])
    const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profile.id })
    return resolveUserAccess((entitlements ?? []) as ProductEntitlementRecord[], undefined, undefined, subscriptionMap)
  })()

  let includedEntriesCountQuery = supabase
    .from('journal_entries')
    .select('id', { count: 'exact', head: true })
  if (consentV2Enabled) {
    includedEntriesCountQuery = includedEntriesCountQuery.eq('include_in_insights', true)
  }

  const patternsPromise = Promise.all([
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
  ])

  // Saved conversations belong to the captures view only.
  const capturesPromise = options.captures
    ? supabase
        .from('oracle_captures')
        .select(
          'id, captured_text, source_role, include_in_insights, include_in_planner, thread_messages, tradition, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(12)
    : Promise.resolve({ data: [] as OracleCaptureRow[] })

  const [access, clerkUser, [patternsRes, entryCountRes, includedCountRes, settingsRes], oracleCapturesRes, profileRes] =
    await Promise.all([accessPromise, clerkPromise, patternsPromise, capturesPromise, profilePromise])

  const isAppAdmin = clerkUser?.publicMetadata?.isAdmin === true
  const hasOracleAccess = isAppAdmin || access.hasOracleAccess
  const profileId = profileRes.data?.id

  const rawPatterns = (patternsRes.data ?? []) as PatternRow[]
  const skyYear = Number(todayISO().slice(0, 4))

  // The ephemeris read only needs the pattern rows, so it runs beside the
  // backdrop split rather than after it. Backdrop skies are never drawn as
  // patterns, so their rows are simply left unused.
  const [{ patterns, backdrop }, skyDaysByPatternId, openedSkies] = await Promise.all([
    separateBackdrop(supabase, profileId, rawPatterns),
    loadPatternSkyDays(supabase, profileId, skyYear, rawPatterns).catch(() => ({})),
    loadOpenedSkies(supabase, profileId),
  ])

  const settingsRow = settingsRes.data
  const journalEntriesCount = entryCountRes.error ? 0 : entryCountRes.count ?? 0
  const includedEntriesCount = includedCountRes.error ? 0 : includedCountRes.count ?? 0
  const oracleCaptures = (oracleCapturesRes.data ?? []) as OracleCaptureRow[]

  const showEmptyState = consentV2Enabled && includedEntriesCount === 0

  // Only the featured patterns show entry text, and only their first few
  // entries; every other row is a title and a date.
  const evidenceEntryIds = Array.from(
    new Set(
      selectFeatured(patterns).flatMap((p) =>
        parseEvidence(p.evidence)
          .slice(0, FEATURED_EVIDENCE_SHOWN)
          .map((e) => e.entry_id),
      ),
    ),
  )
  const bodyByEntryId = new Map<string, string>()
  if (hasOracleAccess && evidenceEntryIds.length > 0) {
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
  const savedVoiceLabel = settingsRow?.journal_insight_voice_label ?? VOICE_PRESETS[DEFAULT_VOICE_KEY].label

  return {
    newPatterns: newPatternCandidates(patterns, openedSkies),
    isAppAdmin,
    hasOracleAccess,
    consentV2Enabled,
    memoryDefaultsEnabled,
    patterns,
    backdrop,
    journalEntriesCount,
    includedEntriesCount,
    oracleCaptures,
    showEmptyState,
    bodyByEntryId,
    inFlightCount,
    savedVoiceLabel,
    skyYear,
    skyDaysByPatternId,
  }
}
