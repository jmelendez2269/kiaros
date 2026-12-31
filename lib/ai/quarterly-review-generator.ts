/**
 * quarterly-review-generator.ts
 *
 * Generates the AI synthesis + stats_snapshot for a completed quarterly
 * review. Called from the /api/quarterly-review route handler after the
 * user content has been saved.
 *
 * Stats are pulled from daily_logs, journal_entries, oracle_captures,
 * and curriculum_sessions for the quarter's date range. The synthesis
 * is a 2–3 paragraph Claude write-up — see quarterly-review-system-prompt.ts.
 */

import { generateText } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'

import { assertStillShared, ifShared, requireConsent } from '@/lib/context/load-consent'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { countByArea } from '@/lib/journal/entry-context'
import { loadCoursesByGoal } from '@/lib/curriculum/course-goal'
import { isJournalConsentV2Enabled } from '@/lib/feature-flags'
import {
  assembleQuarterlyReviewSystemPrompt,
  assembleQuarterlyReviewUserPrompt,
  type PriorQuarterContext,
  type QuarterlyReviewPromptContext,
  type QuarterlyReviewStats,
} from './quarterly-review-system-prompt'
import { recordUsage } from './usage'
import { loadBlueprintForYear } from '@/lib/blueprint/load'
import type { NatalChart } from '@/types/blueprint'
import { isFormQuarterlyReviewRow } from '@/lib/reviews/quarter-review-row'

const MODEL_ID = 'claude-sonnet-4-6'
const MAX_OUTPUT_TOKENS = 600

const QUARTER_MONTHS_LABEL: Record<number, string> = {
  1: 'Jan — Mar',
  2: 'Apr — Jun',
  3: 'Jul — Sep',
  4: 'Oct — Dec',
}

export interface GenerateReviewSummaryOptions {
  userProfileId: string
  planYear: number
  quarter: number   // 1–4
  wins: string[]
  challenges: string[]
  pivots: string | null
  nextQuarterIntentions: string | null
}

export interface GenerateReviewSummaryResult {
  aiSummary: string
  statsSnapshot: QuarterlyReviewStats
  modelUsed: string
}

export interface QuarterlyReviewPromptBundle {
  systemPrompt: string
  userPrompt: string
  statsSnapshot: QuarterlyReviewStats
  modelId: string
}

export const QUARTERLY_REVIEW_MODEL_ID = MODEL_ID
export const QUARTERLY_REVIEW_MAX_OUTPUT_TOKENS = MAX_OUTPUT_TOKENS

export function quarterlyReviewModel() {
  return anthropic(MODEL_ID)
}

/**
 * Loads everything needed to build the LLM call for a quarterly review,
 * but does not invoke the model. Shared by both the non-streaming
 * generator and the streaming endpoint so they stay aligned on prompts
 * and stats.
 */
/** Course sessions done this quarter, by the area goal their course serves. Empty until migration 0060 has run. */
async function courseSessionsByGoal(userProfileId: string, rows: Array<{ status: string; curriculum_plan_id: string }>): Promise<Array<{ goal: string; done: number }>> {
  const coursesByGoal = await loadCoursesByGoal(userProfileId)
  if (!coursesByGoal.size) return []
  const { data: goals } = await createAdminSupabase().from('area_goals').select('id, title').in('id', [...coursesByGoal.keys()])
  const titleOf = new Map((goals ?? []).map((g) => [g.id, g.title]))
  const goalOfPlan = new Map<string, string>()
  for (const [goalId, courses] of coursesByGoal) for (const c of courses) goalOfPlan.set(c.id, goalId)
  const done = new Map<string, number>()
  for (const row of rows) {
    const goalId = goalOfPlan.get(row.curriculum_plan_id)
    if (row.status === 'done' && goalId) done.set(goalId, (done.get(goalId) ?? 0) + 1)
  }
  return [...done.entries()].map(([goalId, count]) => ({ goal: titleOf.get(goalId) ?? 'A goal', done: count })).sort((a, b) => b.done - a.done)
}

export async function loadQuarterlyReviewPromptBundle(
  opts: GenerateReviewSummaryOptions,
): Promise<QuarterlyReviewPromptBundle> {
  const { userProfileId, planYear, quarter, wins, challenges, pivots, nextQuarterIntentions } = opts

  if (quarter < 1 || quarter > 4) {
    throw new Error(`Invalid quarter: ${quarter}`)
  }

  const admin = createAdminSupabase()
  const { start, end } = quarterDateRange(planYear, quarter)
  const prior = priorQuarterCoords(planYear, quarter)
  const consent = await requireConsent(userProfileId)

  const [
    profileRes,
    blueprintRes,
    patternsRes,
    dailyLogsRes,
    journalEntriesRes,
    captureRes,
    sessionsRes,
    priorReviewRes,
    areaGoalsActiveRes,
    areaGoalsCompletedRes,
    goalLinkedTasksRes,
    areaJournalRes,
  ] = await Promise.all([
    admin
      .from('user_profiles')
      .select('display_name, natal_chart, year_vision, word_of_year, what_to_release')
      .eq('id', userProfileId)
      .maybeSingle(),
    loadBlueprintForYear(userProfileId, planYear, false),
    admin
      .from('user_pattern_insights')
      .select('pattern_type, pattern_key, sample_size, confidence, summary, evidence')
      .eq('user_id', userProfileId)
      .order('confidence', { ascending: false })
      .limit(8),
    ifShared(consent.checkIns, () => admin
      .from('daily_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userProfileId)
      .gte('log_date', start)
      .lte('log_date', end)),
    admin
      .from('journal_entries')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userProfileId)
      .eq('include_in_insights', true)
      .gte('entry_date', start)
      .lte('entry_date', end),
    admin
      .from('oracle_captures')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userProfileId)
      .gte('created_at', `${start}T00:00:00Z`)
      .lte('created_at', `${end}T23:59:59Z`),
    admin
      .from('curriculum_sessions')
      .select('status, curriculum_plan_id')
      .eq('user_id', userProfileId)
      .gte('scheduled_for', start)
      .lte('scheduled_for', end),
    admin
      .from('quarterly_reviews')
      .select(
        'quarter, plan_year, ai_summary, wins, challenges, pivots, next_quarter_intentions, completed_at, stats_snapshot',
      )
      .eq('user_id', userProfileId)
      .eq('plan_year', prior.year)
      .eq('quarter', prior.quarter)
      .gte('quarter', 1)
      .lte('quarter', 4)
      .not('completed_at', 'is', null)
      .maybeSingle(),
    admin
      .from('area_goals')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userProfileId)
      .eq('status', 'active'),
    admin
      .from('area_goals')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userProfileId)
      .eq('status', 'completed')
      .gte('updated_at', `${start}T00:00:00Z`)
      .lte('updated_at', `${end}T23:59:59Z`),
    ifShared(consent.plans, () => admin
      .from('plan_items')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userProfileId)
      .not('area_goal_id', 'is', null)
      .not('completed_at', 'is', null)
      .gte('item_date', start)
      .lte('item_date', end)),
    // Which life areas the member wrote for: the composer keeps the area's name in transit_context.
    admin
      .from('journal_entries')
      .select('transit_context')
      .eq('user_id', userProfileId)
      .eq('include_in_insights', true)
      .not('transit_context->>area', 'is', null)
      .gte('entry_date', start)
      .lte('entry_date', end),
  ])

  if (!profileRes.data) {
    throw new Error(`Profile not found for user ${userProfileId}`)
  }
  if (!blueprintRes) {
    throw new Error(`No ready blueprint for user ${userProfileId} year ${planYear}`)
  }
  if (!profileRes.data.natal_chart) {
    throw new Error('Natal chart missing — cannot personalise summary')
  }

  const quarters = blueprintRes.blueprint.quarters
  const quarterBlueprint = quarters.find((q) => q.quarter === quarter) ?? null

  const sessionRows = sessionsRes.data ?? []
  const sessionsCompleted = sessionRows.filter((s) => s.status === 'done').length
  const sessionsByGoal = await courseSessionsByGoal(userProfileId, sessionRows)

  const statsSnapshot: QuarterlyReviewStats = {
    ...(consent.checkIns ? { daily_logs_count: dailyLogsRes.count ?? 0 } : {}),
    journal_entries_count: journalEntriesRes.count ?? 0,
    oracle_captures_count: captureRes.count ?? 0,
    curriculum_sessions_completed: sessionsCompleted,
    curriculum_sessions_scheduled: sessionRows.length,
    area_goals_active: areaGoalsActiveRes.count ?? 0,
    area_goals_completed_this_quarter: areaGoalsCompletedRes.count ?? 0,
    ...(consent.plans ? { goal_linked_tasks_completed: goalLinkedTasksRes.count ?? 0 } : {}),
    journal_entries_by_area: countByArea((areaJournalRes.data ?? []).map((row) => row.transit_context)),
    curriculum_sessions_by_goal: sessionsByGoal,
  }

  const priorQuarter: PriorQuarterContext | null = isFormQuarterlyReviewRow(priorReviewRes.data)
    ? {
        quarter: priorReviewRes.data.quarter,
        planYear: priorReviewRes.data.plan_year,
        aiSummary: priorReviewRes.data.ai_summary,
        wins: coerceStringArray(priorReviewRes.data.wins),
        challenges: coerceStringArray(priorReviewRes.data.challenges),
        pivots: priorReviewRes.data.pivots,
        nextQuarterIntentions: priorReviewRes.data.next_quarter_intentions,
      }
    : null

  const ctx: QuarterlyReviewPromptContext = {
    userName: profileRes.data.display_name ?? 'there',
    natalChart: profileRes.data.natal_chart as unknown as NatalChart,
    planYear,
    quarter,
    quarterMonths: QUARTER_MONTHS_LABEL[quarter] ?? '',
    quarterBlueprint,
    yearTheme: blueprintRes.blueprint.yearTheme || null,
    yearVision: profileRes.data.year_vision ?? null,
    wordOfYear: profileRes.data.word_of_year ?? null,
    whatToRelease: profileRes.data.what_to_release ?? null,
    wins,
    challenges,
    pivots,
    nextQuarterIntentions,
    stats: statsSnapshot,
    journalPatterns: patternsRes.data ?? [],
    priorQuarter,
  }

  return {
    systemPrompt: assembleQuarterlyReviewSystemPrompt(),
    userPrompt: assembleQuarterlyReviewUserPrompt(ctx),
    statsSnapshot,
    modelId: MODEL_ID,
  }
}

function quarterDateRange(planYear: number, quarter: number): { start: string; end: string } {
  const startMonth = (quarter - 1) * 3 + 1
  const endMonth = startMonth + 2
  const start = `${planYear}-${String(startMonth).padStart(2, '0')}-01`
  const lastDay = new Date(planYear, endMonth, 0).getDate()
  const end = `${planYear}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { start, end }
}

function priorQuarterCoords(planYear: number, quarter: number): { year: number; quarter: number } {
  return quarter === 1 ? { year: planYear - 1, quarter: 4 } : { year: planYear, quarter: quarter - 1 }
}

function coerceStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
}

export async function generateQuarterlyReviewSummary(
  opts: GenerateReviewSummaryOptions,
): Promise<GenerateReviewSummaryResult> {
  const bundle = await loadQuarterlyReviewPromptBundle(opts)

  const { text, usage, providerMetadata } = await generateText({
    model: quarterlyReviewModel(),
    system: bundle.systemPrompt,
    prompt: bundle.userPrompt,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    temperature: 0.75,
    abortSignal: AbortSignal.timeout(60_000),
  })

  const aiSummary = text.trim()
  if (!aiSummary) {
    throw new Error('Empty review summary returned from model')
  }

  const anthropicMeta = providerMetadata?.anthropic as
    | { cacheReadInputTokens?: number; cacheCreationInputTokens?: number }
    | undefined
  await recordUsage({
    userId: opts.userProfileId,
    feature: 'quarterly_review',
    model: bundle.modelId,
    messages: 1,
    inputTokens: usage.inputTokens ?? 0,
    inputTokensCached: anthropicMeta?.cacheReadInputTokens ?? 0,
    cacheCreationTokens: anthropicMeta?.cacheCreationInputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
  })

  await assertStillShared(opts.userProfileId, {
    checkIns: bundle.statsSnapshot.daily_logs_count !== undefined,
    plans: bundle.statsSnapshot.goal_linked_tasks_completed !== undefined,
  })

  return {
    aiSummary,
    statsSnapshot: bundle.statsSnapshot,
    modelUsed: bundle.modelId,
  }
}
