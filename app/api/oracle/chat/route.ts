import { streamText, convertToModelMessages, type UIMessage, type ModelMessage } from 'ai'
import { loadStelloquyConsent } from '@/lib/stelloquy-actions/consent'
import { stelloquyActionChatOptions } from '@/lib/stelloquy-actions/chat-options'
import type { NatalChart } from '@/types/blueprint'
import { auth, currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { resolveUserAccess, loadOrderSubscriptionMap, extractStripeOrderIds, type ProductEntitlementRecord } from '@/lib/commerce/entitlements'
import { ifShared, loadOwnConsent } from '@/lib/context/load-consent'
import { createServerSupabase } from '@/lib/supabase/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { buildOracleSystemPromptSegments } from '@/lib/ai/oracle-system-prompt'
import {
  ORACLE_MONTHLY_MESSAGE_LIMIT,
  getMonthlyUsage,
  getUserProfileId,
  recordUsage,
} from '@/lib/ai/usage'
import type { YearEphemeris } from '@/types/blueprint'
import type { Tables } from '@/types/database'
import { recallJournalMemories } from '@/lib/journal/memory-retrieval'
import { contextForQuestion } from '@/lib/context/for-question'
import { parseFocus, reviewYears, sourcesOf, type Source } from '@/lib/context/select'
import { isMemoryImportEnabled, isRelevanceMemoryEnabled } from '@/lib/feature-flags'
import { recallImportedMemories } from '@/lib/memory-import/recall'
import type { RecalledImportedMemory } from '@/lib/memory-import/recall-selection'
import { resolveOracleJournalEntriesForPrompt } from '@/lib/journal/oracle-journal-recall'
import { loadCurrentBlueprint, toBlueprintPromptRecord } from '@/lib/blueprint/load'
import { houseGridForStelloquy } from '@/lib/blueprint/house-grid-for-stelloquy'
import { loadStelloquyPatternInsightsForPrompt } from '@/lib/journal/load-stelloquy-pattern-insights'
import { filterFormQuarterlyReviewRows } from '@/lib/reviews/quarter-review-row'
import {
  cacheTokenUsage,
  defaultProviderFor,
  parseProvider,
  providerOptionsFor,
  resolveModel,
  type AiProvider,
} from '@/lib/ai/models'

export const maxDuration = 60

/**
 * Which model answers. A user on the OpenAI trial list gets OpenAI; an admin
 * can ask for either provider with the X-Kiaros-Model header (used by the
 * /admin/model-trial side-by-side page). Everyone else stays on Claude.
 */
async function pickOracleProvider(req: Request, clerkUserId: string): Promise<AiProvider> {
  const requested = parseProvider(req.headers.get('x-kiaros-model'))
  if (requested) {
    const user = await currentUser()
    if (user?.publicMetadata?.isAdmin === true) return requested
  }
  return defaultProviderFor(clerkUserId)
}

function getErrorMessage(error: unknown): string {
  if (error == null) return 'unknown error'
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  try {
    return JSON.stringify(error)
  } catch {
    return 'unknown error'
  }
}

export async function POST(req: Request) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await req.json()) as { messages?: UIMessage[]; tradition?: string; focus?: unknown }
    const messages = body.messages ?? []
    if (messages.length === 0) {
      return NextResponse.json({ error: 'No messages provided' }, { status: 400 })
    }
    const requestTradition = body.tradition ?? null

    const profileId = await getUserProfileId(userId)
    if (!profileId) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const usage = await getMonthlyUsage(profileId, 'oracle')
    if (usage.messageCount >= ORACLE_MONTHLY_MESSAGE_LIMIT) {
      return NextResponse.json(
        {
          error: 'monthly_limit_reached',
          message: `You've reached this month's Stelloquy limit of ${ORACLE_MONTHLY_MESSAGE_LIMIT} messages. It resets on the first of next month.`,
          limit: ORACLE_MONTHLY_MESSAGE_LIMIT,
          used: usage.messageCount,
        },
        { status: 429 }
      )
    }

    const supabase = await createServerSupabase()
    const today = new Date().toISOString().slice(0, 10)
    const currentYear = new Date().getFullYear()
    const latestQuestion = [...messages].reverse().find(m => m.role === 'user')?.parts.filter(p => p.type === 'text').map(p => p.text).join(' ') ?? ''
    const relevanceMemoryEnabled = isRelevanceMemoryEnabled()
    let recalledMemories: Awaited<ReturnType<typeof recallJournalMemories>> | null = null
    let journalRecallOutcome: 'hit' | 'empty_fallback' | 'error_fallback' = 'empty_fallback'
    let recalledCount = 0
    let termCount = 0
    
    if (relevanceMemoryEnabled) {
      try {
        // Count terms in the built query for diagnostics
        const { buildRecallQuery } = await import('@/lib/journal/recall-query')
        const builtQuery = buildRecallQuery(latestQuestion)
        termCount = builtQuery ? builtQuery.split(' or ').length : 0
        
        recalledMemories = await recallJournalMemories(profileId, latestQuestion)
        recalledCount = recalledMemories?.length ?? 0
        if (recalledCount > 0) {
          journalRecallOutcome = 'hit'
        }
      } catch (recallError) {
        console.error('[oracle-chat] Journal relevance recall failed; using recent allowed entries:', recallError)
        recalledMemories = null
        journalRecallOutcome = 'error_fallback'
      }
    }
    // Imported ChatGPT memories: question-relevant only, never a recency fallback.
    let importedMemories: RecalledImportedMemory[] = []
    if (isMemoryImportEnabled()) {
      try {
        importedMemories = await recallImportedMemories(profileId, latestQuestion)
      } catch (importRecallError) {
        console.error('[oracle-chat] Imported memory recall failed; continuing without it:', importRecallError)
      }
    }
    const journalRecallColumn = 'include_in_stelloquy'
    const consent = await loadStelloquyConsent(supabase)

    const consent = await loadOwnConsent(supabase)
    const [
      profileRes,
      ephemerisRes,
      blueprintRes,
      goalCategoriesRes,
      areaGoalsRes,
      curriculumPlansRes,
      curriculumSessionsRes,
      dailyLogsRes,
      journalEntriesRes,
      oracleCapturesRes,
      patternInsightsRes,
      quarterlyReviewsRes,
      planItemsRes,
      entitlementsRes,
    ] = await Promise.all([
      supabase.from('user_profiles').select('*').maybeSingle(),
      supabase.from('ephemeris_cache').select('data').eq('year', currentYear).maybeSingle(),
      loadCurrentBlueprint(profileId),
      supabase
        .from('goal_categories')
        .select('name, description, success, sort_order')
        .order('sort_order', { ascending: true }),
      supabase
        .from('area_goals')
        .select('title, description, status, target_label, linked_week_number, goal_categories(name)')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(30),
      supabase
        .from('curriculum_plans')
        .select('topic, title, status, intensity, duration_weeks, weekly_hours, objectives, outcomes, skills, summary, start_date, approved_at, created_at')
        .order('created_at', { ascending: false })
        .limit(3),
      supabase
        .from('curriculum_sessions')
        .select('curriculum_title, week_number, title, session_type, scheduled_for, status')
        .gte('scheduled_for', today)
        .order('scheduled_for', { ascending: true })
        .limit(5),
<<<<<<< HEAD
      consent.checkIns
        ? supabase
        .from('daily_logs')
        .select('log_date, energy_level, mood_tag, notes')
        .order('log_date', { ascending: false })
        .limit(3)
        : Promise.resolve({ data: [] as Array<{ log_date: string; energy_level: number | null; mood_tag: string | null; notes: string | null }>, error: null }),
=======
      ifShared(consent.checkIns, () => supabase
        .from('daily_logs')
        .select('log_date, energy_level, mood_tag, notes')
        .order('log_date', { ascending: false })
        .limit(3)),
>>>>>>> origin/cursor/checkin-plan-consent-006f
      supabase
        .from('journal_entries')
        .select('id, entry_date, title, body, mood_tag, is_ritual')
        .eq(journalRecallColumn, true)
        .order('entry_date', { ascending: false })
        .limit(5),
      supabase
        .from('oracle_captures')
        .select('captured_text, source_role, include_in_insights, include_in_planner, created_at')
        .eq('include_in_insights', true)
        .order('created_at', { ascending: false })
        .limit(8),
      supabase
        .from('user_pattern_insights')
        .select('pattern_type, pattern_key, sample_size, confidence, first_seen, last_seen, summary, evidence')
        .eq('user_id', profileId)
        .order('updated_at', { ascending: false })
        .limit(8),
      supabase
        .from('quarterly_reviews')
        .select(
          'plan_year, quarter, completed_at, wins, challenges, pivots, next_quarter_intentions, ai_summary, created_at, stats_snapshot',
        )
        .in('plan_year', reviewYears(today))
        .gte('quarter', 1)
        .lte('quarter', 4)
        .order('plan_year', { ascending: false })
        .order('quarter', { ascending: false })
        .limit(8),
<<<<<<< HEAD
      consent.plans
        ? supabase
=======
      ifShared(consent.plans, () => supabase
>>>>>>> origin/cursor/checkin-plan-consent-006f
        .from('plan_items')
        .select('item_date, title, start_minute, duration_minutes, completed_at, source, area_goals(title)')
        .gte('item_date', today)
        .order('item_date', { ascending: true })
        .order('start_minute', { ascending: true })
<<<<<<< HEAD
        .limit(20)
        : Promise.resolve({ data: [] as Array<{ item_date: string; title: string; start_minute: number | null; duration_minutes: number; completed_at: string | null; source: string; area_goals: { title: string } | { title: string }[] | null }>, error: null }),
=======
        .limit(20)),
>>>>>>> origin/cursor/checkin-plan-consent-006f
      supabase
        .from('product_entitlements')
        .select('id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan')
        .eq('user_id', profileId)
        .neq('status', 'revoked'),
    ])

    // Load subscription info
    const admin = createAdminSupabase()
    const orderIds = extractStripeOrderIds(entitlementsRes.data ?? []);
    const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profileId });

    const access = resolveUserAccess(
      (entitlementsRes.data ?? []) as ProductEntitlementRecord[],
      undefined,
      undefined,
      subscriptionMap
    )
    if (!access.hasOracleAccess) {
      return NextResponse.json(
        {
          error: 'oracle_upgrade_required',
          message: 'Stelloquy is available with an active Planner + Oracle entitlement.',
        },
        { status: 403 }
      )
    }

    const related = await contextForQuestion({
      db: supabase,
      userId: profileId,
      question: latestQuestion,
      today,
      focus: parseFocus(body.focus),
      blueprint: blueprintRes,
      areas: (goalCategoriesRes.data ?? []).map((c: { name: string }) => ({
        name: c.name,
        goals: ((areaGoalsRes.data ?? []) as unknown as Array<{ title: string; goal_categories: { name: string } | { name: string }[] | null }>)
          .filter((g) => (Array.isArray(g.goal_categories) ? g.goal_categories[0] : g.goal_categories)?.name === c.name)
          .map((g) => g.title),
      })),
      matched: relevanceMemoryEnabled && journalRecallOutcome !== 'error_fallback' ? recalledMemories ?? [] : null,
    }).catch((error) => {
      console.error('[oracle-chat] Shared context unavailable; answering without it:', error)
      return null
    })

    const { entries: oracleJournalEntries, relevanceSources } = resolveOracleJournalEntriesForPrompt(
      relevanceMemoryEnabled,
      related?.memories ?? recalledMemories,
      journalEntriesRes.data,
    )

    // Log journal recall outcome
    const fallbackCount = relevanceSources === null ? (journalEntriesRes.data?.length ?? 0) : 0
    console.log(JSON.stringify({
      event: 'journal_recall',
      outcome: journalRecallOutcome,
      recalled_count: recalledCount,
      fallback_count: fallbackCount,
      term_count: termCount,
    }))

    const patternInsightsForPrompt = await loadStelloquyPatternInsightsForPrompt(
      supabase,
      profileId,
      (patternInsightsRes.data ?? []) as Pick<
        Tables<'user_pattern_insights'>,
        'pattern_type' | 'pattern_key' | 'sample_size' | 'confidence' | 'first_seen' | 'last_seen' | 'summary' | 'evidence'
      >[],
      'oracle-chat',
    )

    const areaGoalRows = (areaGoalsRes.data ?? []) as unknown as Array<{
      title: string
      status: string
      goal_categories: { name: string } | { name: string }[] | null
    }>
    // The year by house, with the member's active goals in their houses. Optional: Stelloquy answers the same without it.
    const houseGrid = houseGridForStelloquy({
      natalChart: profileRes.data?.natal_chart ?? null,
      birthDate: profileRes.data?.birth_date ?? null,
      blueprint: blueprintRes,
      goals: areaGoalRows.flatMap((g) => {
        const cat = Array.isArray(g.goal_categories) ? g.goal_categories[0] : g.goal_categories
        return g.status === 'active' && cat?.name ? [{ title: g.title, areaName: cat.name }] : []
      }),
    })

    const { cached, dynamic } = buildOracleSystemPromptSegments({
      houseGrid,
      profile: profileRes.data,
      ephemeris: (ephemerisRes.data?.data as unknown as YearEphemeris) ?? null,
      blueprint: toBlueprintPromptRecord(blueprintRes),
      goalCategories: (goalCategoriesRes.data ?? []) as Pick<
        Tables<'goal_categories'>,
        'name' | 'description' | 'success' | 'sort_order'
      >[],
      areaGoals: ((areaGoalsRes.data ?? []) as unknown as Array<{
        title: string
        description: string | null
        status: string
        target_label: string | null
        linked_week_number: number | null
        goal_categories: { name: string } | { name: string }[] | null
      }>).map((g) => {
        const cat = Array.isArray(g.goal_categories) ? g.goal_categories[0] : g.goal_categories
        return {
          title: g.title,
          description: g.description,
          status: g.status,
          target_label: g.target_label,
          linked_week_number: g.linked_week_number,
          category_name: cat?.name ?? null,
        }
      }),
      curriculumPlans: (curriculumPlansRes.data ?? []) as Pick<
        Tables<'curriculum_plans'>,
        | 'topic' | 'title' | 'status' | 'intensity' | 'duration_weeks' | 'weekly_hours'
        | 'objectives' | 'outcomes' | 'skills' | 'summary' | 'start_date' | 'approved_at' | 'created_at'
      >[],
      curriculumSessions: (curriculumSessionsRes.data ?? []) as Pick<
        Tables<'curriculum_sessions'>,
        'curriculum_title' | 'week_number' | 'title' | 'session_type' | 'scheduled_for' | 'status'
      >[],
      dailyLogs: (consent.checkIns ? (dailyLogsRes.data ?? []) : []) as Pick<
        Tables<'daily_logs'>,
        'log_date' | 'energy_level' | 'mood_tag' | 'notes'
      >[],
      journalEntries: oracleJournalEntries,
      recalledJournal: !!relevanceSources,
      answerContext: related?.context ?? null,
      importedMemories,
      oracleCaptures: (oracleCapturesRes.data ?? []) as Pick<
        Tables<'oracle_captures'>,
        'captured_text' | 'source_role' | 'include_in_insights' | 'include_in_planner' | 'created_at'
      >[],
      patternInsights: patternInsightsForPrompt,
      quarterlyReviews: filterFormQuarterlyReviewRows(
        (quarterlyReviewsRes.data ?? []) as Pick<
          Tables<'quarterly_reviews'>,
          | 'quarter'
          | 'completed_at'
          | 'wins'
          | 'challenges'
          | 'pivots'
          | 'next_quarter_intentions'
          | 'ai_summary'
          | 'created_at'
          | 'stats_snapshot'
        >[],
      ).slice(0, 2),
      planItems: ((consent.plans ? (planItemsRes.data ?? []) : []) as unknown as Array<{
        item_date: string
        title: string
        start_minute: number | null
        duration_minutes: number
        completed_at: string | null
        source: string
        area_goals: { title: string } | { title: string }[] | null
      }>).map((item) => {
        const goal = Array.isArray(item.area_goals) ? item.area_goals[0] : item.area_goals
        return {
          item_date: item.item_date,
          title: item.title,
          start_minute: item.start_minute,
          duration_minutes: item.duration_minutes,
          completed_at: item.completed_at,
          source: item.source,
          goal_title: goal?.title ?? null,
        }
      }),
      today,
      tradition: requestTradition ?? profileRes.data?.tradition ?? null,
    })

    const userMessages = await convertToModelMessages(messages, { ignoreIncompleteToolCalls: true })

    // Build system messages. The static layer (persona + natal chart + blueprint)
    // is marked for Anthropic prompt caching — ~90% discount on repeated reads.
    const systemMessages: ModelMessage[] = []
    if (cached) {
      systemMessages.push({
        role: 'system',
        content: cached,
        providerOptions: {
          anthropic: { cacheControl: { type: 'ephemeral' } },
        },
      })
    }
    systemMessages.push({ role: 'system', content: dynamic })

    const actionChat = await stelloquyActionChatOptions({
      messages,
      profileId,
      natalChart: (profileRes.data?.natal_chart ?? null) as NatalChart | null,
      today,
      plansShared: consent.plans,
    })
    if (actionChat.extraSystem) systemMessages.push({ role: 'system', content: actionChat.extraSystem })

    const provider = await pickOracleProvider(req, userId)
    const { model, modelId } = resolveModel('oracle', provider)
    const providerOptions = providerOptionsFor(provider)

    const result = streamText({
      model,
      messages: [...systemMessages, ...userMessages],
      ...(actionChat.tools ? { tools: actionChat.tools, stopWhen: actionChat.stopWhen } : {}),
      ...(providerOptions ? { providerOptions } : {}),
      onFinish: async ({ totalUsage, providerMetadata }) => {
        await recordUsage({
          userId: profileId,
          feature: 'oracle',
          model: modelId,
          messages: 1,
          inputTokens: totalUsage.inputTokens ?? 0,
          ...cacheTokenUsage(provider, totalUsage, providerMetadata),
          outputTokens: totalUsage.outputTokens ?? 0,
        })
      },
    })

    const sources: Source[] = [
      ...((relevanceSources ?? journalEntriesRes.data ?? []) as Array<{ id: string; entry_date: string; title: string | null }>).map((e) => ({
        kind: 'Journal', label: `${(e.title || 'Journal entry').slice(0, 80)} · ${e.entry_date}`, href: `/journal?entry=${encodeURIComponent(e.id)}`,
      })),
      ...(related ? sourcesOf(related.context) : []),
    ]

    return result.toUIMessageStreamResponse<UIMessage<{ sources: Source[] }>>({
      originalMessages: messages as UIMessage<{ sources: Source[] }>[],
      messageMetadata: ({ part }) => (part.type === 'start' && sources.length ? { sources } : undefined),
      headers: {
        'X-Kiaros-Model': modelId,
        ...(relevanceSources
          ? {
              'X-Kairos-Memory-Sources': encodeURIComponent(
                JSON.stringify(relevanceSources.map((e) => ({ id: e.id, date: e.entry_date, title: e.title }))),
              ),
            }
          : {}),
        ...(importedMemories.length > 0
          ? {
              'X-Kairos-Imported-Memory-Sources': encodeURIComponent(
                JSON.stringify(importedMemories.map((m) => ({ id: m.id, imported_on: m.imported_on }))),
              ),
            }
          : {}),
      },
      onError: (error) => {
        const message = getErrorMessage(error)
        console.error('[oracle-chat] Stream error:', error)
        return message
      },
    })
  } catch (error) {
    console.error('[oracle-chat] Failed to respond:', error)
    return NextResponse.json({ error: getErrorMessage(error) }, { status: 500 })
  }
}
