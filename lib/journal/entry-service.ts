import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { after } from 'next/server'
import { resyncPatternSynthesisForTargets } from '@/lib/ai/journal-insight-synthesis'
import { memberHasOracleAccess } from '@/lib/commerce/member-oracle-access'
import type { ProductEntitlementRecord } from '@/lib/commerce/entitlements'
import { isJournalConsentV2Enabled, isMemoryDefaultsEnabled } from '@/lib/feature-flags'
import { applyMemoryImportanceHeuristicIfNeeded } from '@/lib/journal/consent-persist'
import { loadJournalMemorySettings } from '@/lib/journal/load-memory-settings'
import { resolveNewEntryConsent } from '@/lib/journal/memory-defaults'
import {
  normalizeJournalConsent,
  type JournalConsentCompatibilityInput,
  type JournalConsentState,
} from '@/lib/journal/consent'
import {
  buildJournalAspectInserts,
  buildJournalSkyInsert,
  buildJournalTransitContext,
  computeCyclePhase,
  getPatternRefreshTargets,
  humanizeLunarPhase,
} from '@/lib/journal/intelligence'
import { collectRpcErrors, resolveEntrySkyDay } from '@/lib/journal/entry-sky'
import { formatPatternLabel, type TouchedPattern } from '@/lib/journal/pattern-discoveries'
import type { PatternRefreshTarget } from '@/lib/journal/intelligence'
import { computeNatalChart, computeYearEphemeris } from '@/lib/ephemeris'
import { createServerSupabase } from '@/lib/supabase/server'
import type { HouseSystem, NatalChart, YearEphemeris } from '@/types/blueprint'
import type { Database, Json, Tables, TablesInsert } from '@/types/database'

export type JournalEntrySource = 'journal_api' | 'today_quick_entry'

export type CreateJournalEntryInput = {
  title?: string | null
  body: string
  entryDate: string
  isRitual?: boolean
  transitContext?: Json | null
  consent?: JournalConsentCompatibilityInput
  source: JournalEntrySource
}

export type CreatedJournalEntry = Pick<
  Tables<'journal_entries'>,
  | 'id'
  | 'title'
  | 'body'
  | 'entry_date'
  | 'is_ritual'
  | 'created_at'
  | 'oracle_memory'
  | 'include_in_insights'
  | 'include_in_stelloquy'
  | 'memory_pinned'
  | 'memory_importance'
  | 'lunar_phase'
  | 'lunar_sign'
  | 'transit_context'
>

export type CreatedJournalEntryWithPatterns = CreatedJournalEntry & {
  /** Sky patterns this entry was counted toward; empty when it joined none. */
  patterns: TouchedPattern[]
}

export type CreateJournalEntryResult =
  | { success: true; data: CreatedJournalEntryWithPatterns }
  | {
      success: false
      code: 'profile_not_found' | 'profile_read_failed' | 'entry_write_failed'
      error: string
    }

type JournalEntryV2Insert = TablesInsert<'journal_entries'> & JournalConsentState

function failure(
  code: Extract<CreateJournalEntryResult, { success: false }>['code'],
  error: string,
): CreateJournalEntryResult {
  return { success: false, code, error }
}

/**
 * The single server-only boundary for journal creation. Authorization remains
 * at each caller because the journal API and authenticated Today action have
 * different access and error contracts.
 */
export async function createJournalEntry(
  input: CreateJournalEntryInput,
): Promise<CreateJournalEntryResult> {
  const consentV2Enabled = isJournalConsentV2Enabled()
  const memoryDefaultsEnabled = isMemoryDefaultsEnabled() && consentV2Enabled
  const supabase: SupabaseClient<Database> = await createServerSupabase()

  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select(
      'id, cycle_enabled, avg_cycle_length, avg_period_length, natal_chart, house_system, birth_date, birth_time, birth_time_unknown, birth_tz, birth_lat, birth_lng',
    )
    .maybeSingle()

  if (profileError) return failure('profile_read_failed', profileError.message)
  if (!profile) return failure('profile_not_found', 'User profile not found')

  let resolvedConsentInput = input.consent ?? {}
  if (memoryDefaultsEnabled) {
    const memorySettings = await loadJournalMemorySettings(supabase, profile.id)
    const { data: entitlements } = await supabase
      .from('product_entitlements')
      .select('*')
      .eq('user_id', profile.id)
    const hasOracle = await memberHasOracleAccess(
      profile.id,
      (entitlements ?? []) as ProductEntitlementRecord[],
    )
    const merged = resolveNewEntryConsent(memorySettings, hasOracle, input.consent)
    resolvedConsentInput = merged
  }

  const consent = normalizeJournalConsent(resolvedConsentInput, consentV2Enabled)
  const consentState = memoryDefaultsEnabled
    ? applyMemoryImportanceHeuristicIfNeeded(consent.state, {
        body: input.body,
        isRitual: input.isRitual ?? false,
        hadManualImportance: false,
      })
    : consent.state

  const entryYear = Number(input.entryDate.slice(0, 4))
  const { data: cachedEphemeris } = await supabase
    .from('ephemeris_cache')
    .select('data')
    .eq('user_id', profile.id)
    .eq('year', entryYear)
    .maybeSingle()

  const ephemeris = (cachedEphemeris?.data as unknown as YearEphemeris | null) ?? null
  // The cache is only written when a Blueprint is generated, so a new member
  // may have none. Compute just this day rather than saving the entry unstamped.
  const skyDay = resolveEntrySkyDay({
    cached: ephemeris,
    entryDate: input.entryDate,
    compute: () => {
      let natalChart = profile.natal_chart as unknown as NatalChart | null
      if (!natalChart || typeof natalChart !== 'object') {
        if (!profile.birth_date || profile.birth_lat == null || profile.birth_lng == null) {
          throw new Error('no natal chart and birth data is incomplete')
        }
        natalChart = computeNatalChart(
          {
            date: profile.birth_date,
            time: profile.birth_time ?? null,
            timezone: profile.birth_tz ?? null,
            lat: profile.birth_lat,
            lng: profile.birth_lng,
            timeUnknown: profile.birth_time_unknown ?? false,
          },
          (profile.house_system as HouseSystem | null) ?? 'whole_sign',
        )
      }
      return (
        computeYearEphemeris({
          userId: profile.id,
          natalChart,
          startDate: input.entryDate,
          endDate: input.entryDate,
          year: entryYear,
        }).days[0] ?? null
      )
    },
  })
  const ephemerisDay = skyDay.day
  if (skyDay.source === 'computed') {
    console.warn(
      `[journal/create:${input.source}] No cached sky for ${input.entryDate}; computed it directly for user ${profile.id}`,
    )
  } else if (skyDay.source === 'missing') {
    console.error(
      `[journal/create:${input.source}] Could not resolve sky for ${input.entryDate}; entry will save without a sky stamp or pattern rows (user ${profile.id}): ${skyDay.reason}`,
    )
  }
  const transitContext = buildJournalTransitContext(input.transitContext ?? null, ephemerisDay)

  let cyclePhase: string | null = null
  if (profile.cycle_enabled && profile.avg_cycle_length && profile.avg_period_length) {
    const { data: cycleEntry } = await supabase
      .from('cycle_entries')
      .select('period_start')
      .lte('period_start', input.entryDate)
      .order('period_start', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (cycleEntry) {
      cyclePhase = computeCyclePhase(
        input.entryDate,
        cycleEntry.period_start,
        profile.avg_cycle_length,
        profile.avg_period_length,
      )
    }
  }

  // The day's check-in mood, when the member checked in that day (saveCheckIn keeps it current afterwards).
  const { data: dayLog } = await supabase.from('daily_logs').select('mood_tag').eq('log_date', input.entryDate).maybeSingle()

  const baseInsert: TablesInsert<'journal_entries'> = {
    user_id: profile.id,
    title: input.title?.trim() || null,
    body: input.body,
    entry_date: input.entryDate,
    is_ritual: input.isRitual ?? false,
    lunar_phase: ephemerisDay ? humanizeLunarPhase(ephemerisDay.moon.lunarPhase) : null,
    lunar_sign: ephemerisDay?.moon.sign ?? null,
    cycle_phase: cyclePhase,
    transit_context: transitContext,
    mood_tag: dayLog?.mood_tag ?? null,
  }

  const entryInsert: TablesInsert<'journal_entries'> | JournalEntryV2Insert = consent.persistV2Fields
    ? { ...baseInsert, ...consentState }
    : consent.persistStelloquyRecall
      ? {
          ...baseInsert,
          include_in_stelloquy: consentState.include_in_stelloquy,
          oracle_memory: consent.oracleMemory,
        }
      : baseInsert

  const { data, error } = await supabase
    .from('journal_entries')
    .insert(entryInsert)
    .select(
      'id, title, body, entry_date, is_ritual, created_at, oracle_memory, include_in_insights, include_in_stelloquy, memory_pinned, memory_importance, lunar_phase, lunar_sign, transit_context',
    )
    .single()

  if (error || !data) {
    return failure('entry_write_failed', error?.message ?? 'Failed to save journal entry')
  }

  if (ephemerisDay) {
    const skyInsert = buildJournalSkyInsert({
      userId: profile.id,
      journalEntryId: data.id,
      entryDate: input.entryDate,
      day: ephemerisDay,
    })

    const { error: skyError } = await supabase
      .from('journal_entry_sky')
      .upsert(skyInsert, { onConflict: 'journal_entry_id' })

    if (skyError) {
      console.error(`[journal/create:${input.source}] Failed to persist sky metadata:`, skyError)
    }

    const aspectInserts = buildJournalAspectInserts({
      userId: profile.id,
      journalEntryId: data.id,
      entryDate: input.entryDate,
      day: ephemerisDay,
    })

    if (aspectInserts.length > 0) {
      const { error: aspectError } = await supabase
        .from('journal_entry_aspects')
        .upsert(aspectInserts, { onConflict: 'journal_entry_id,aspect_key' })

      if (aspectError) {
        console.error(`[journal/create:${input.source}] Failed to persist aspect metadata:`, aspectError)
      }
    }

    const shouldRefreshPatterns = !consentV2Enabled || consentState.include_in_insights
    if (!shouldRefreshPatterns) return { success: true, data: { ...data, patterns: [] } }

    const refreshTargets = getPatternRefreshTargets(ephemerisDay)
    try {
      // supabase-js resolves with `{ error }` instead of throwing, so check each result.
      const results = await Promise.all(
        refreshTargets.map((target) =>
          supabase.rpc('refresh_user_pattern_insight', {
            p_user_id: profile.id,
            p_pattern_type: target.patternType,
            p_pattern_key: target.patternKey,
            p_last_entry_id: data.id,
          }),
        ),
      )
      const rpcErrors = collectRpcErrors(results)
      if (rpcErrors.length > 0) {
        console.error(
          `[journal/create:${input.source}] ${rpcErrors.length}/${results.length} pattern refreshes failed for entry ${data.id}:`,
          rpcErrors,
        )
      }
    } catch (patternError: unknown) {
      console.error(`[journal/create:${input.source}] Failed to refresh pattern insights:`, patternError)
    }

    const patterns = await readTouchedPatterns(supabase, profile.id, refreshTargets, input.source)

    after(() =>
      resyncPatternSynthesisForTargets({ userProfileId: profile.id, targets: refreshTargets }).catch(
        (error: unknown) =>
          console.error(
            `[journal/create:${input.source}] Failed to resync AI pattern synthesis:`,
            error,
          ),
      ),
    )

    return { success: true, data: { ...data, patterns } }
  }

  return { success: true, data: { ...data, patterns: [] } }
}

/**
 * Reads back the pattern rows the entry was just counted toward, so the save
 * confirmation can name them with their new sizes. A failed read still lists
 * the patterns, without sizes: the refresh itself already ran.
 */
async function readTouchedPatterns(
  supabase: SupabaseClient<Database>,
  userProfileId: string,
  targets: PatternRefreshTarget[],
  source: JournalEntrySource,
): Promise<TouchedPattern[]> {
  if (targets.length === 0) return []

  const sizes = new Map<string, number>()
  const { data: rows, error } = await supabase
    .from('user_pattern_insights')
    .select('pattern_type, pattern_key, sample_size')
    .eq('user_id', userProfileId)
    .in('pattern_type', Array.from(new Set(targets.map((t) => t.patternType))))
    .in('pattern_key', Array.from(new Set(targets.map((t) => t.patternKey))))

  if (error) {
    console.error(`[journal/create:${source}] Could not read back touched patterns:`, error)
  } else {
    for (const row of rows ?? []) sizes.set(`${row.pattern_type}:${row.pattern_key}`, row.sample_size)
  }

  return targets.map((target) => ({
    patternType: target.patternType,
    patternKey: target.patternKey,
    label: formatPatternLabel(target.patternType, target.patternKey),
    sampleSize: sizes.get(`${target.patternType}:${target.patternKey}`) ?? null,
  }))
}
