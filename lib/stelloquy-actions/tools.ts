import 'server-only'
import { tool } from 'ai'
import { createAdminSupabase } from '@/lib/supabase/admin'
import type { NatalChart, WeekBlueprint } from '@/types/blueprint'
import { ACTION_COPY } from './copy'
import { calculateSkyForDate } from './sky'
import { skyTimeline } from './timeline'
import { findIntentionWindows } from './windows'
import {
  countReworksThisMonth,
  insertProposal,
  REWORK_MONTHLY_LIMIT,
} from './proposals'
import {
  plannerProposalInputSchema,
  skyInputSchema,
  timelineInputSchema,
  windowInputSchema,
  yearReworkInputSchema,
} from './schemas'
import { loadStelloquyConsent } from './consent'
import { createServerSupabase } from '@/lib/supabase/server'

export interface ActionToolContext {
  profileId: string
  natalChart: NatalChart | null
  today: string
  crisis: boolean
}

async function currentWeeks(profileId: string, today: string): Promise<{
  planYear: number
  version: number
  weeks: WeekBlueprint[]
} | null> {
  const admin = createAdminSupabase()
  const planYear = Number(today.slice(0, 4))
  const { data } = await admin
    .from('blueprints')
    .select('plan_year, version, weeks')
    .eq('user_id', profileId)
    .eq('plan_year', planYear)
    .eq('status', 'ready')
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!data) return null
  return {
    planYear: data.plan_year,
    version: data.version,
    weeks: Array.isArray(data.weeks) ? (data.weeks as WeekBlueprint[]) : [],
  }
}

export function buildStelloquyActionTools(ctx: ActionToolContext) {
  const calculateSky = tool({
    description: 'Calculate the sky and personal transits for one date. Returns a card of calculated positions.',
    inputSchema: skyInputSchema,
    execute: async ({ date }) => {
      if (!ctx.natalChart) {
        return { kind: 'sky', date, error: ACTION_COPY.missingChart, calculated: true }
      }
      return calculateSkyForDate(date, ctx.natalChart)
    },
  })

  const skyTimelineTool = tool({
    description: 'List calculated sky events over a date range of at most 62 days.',
    inputSchema: timelineInputSchema,
    execute: async ({ start, end }) => skyTimeline(start, end),
  })

  const findIntentionWindow = tool({
    description: 'Find a few dates for an intention using moon phase, planetary day, retrogrades and eclipses. Reasons are listed. No scores.',
    inputSchema: windowInputSchema,
    execute: async ({ intention, start, end }) => findIntentionWindows({ intention, start, end }),
  })

  const tools = {
    calculateSky,
    skyTimeline: skyTimelineTool,
    findIntentionWindow,
  }

  if (ctx.crisis) return tools

  return {
    ...tools,
    proposePlannerChanges: tool({
      description: 'Create a planner proposal to add, move, or set aside items. Nothing changes until the member approves.',
      inputSchema: plannerProposalInputSchema,
      execute: async ({ summary, changes }) => {
        const supabase = await createServerSupabase()
        const consent = await loadStelloquyConsent(supabase)
        if (!consent.plans) {
          const namedOnly = changes.every((c) => c.action === 'add')
          if (!namedOnly) return { error: ACTION_COPY.plansPrivate }
        }
        for (const change of changes) {
          if (change.action === 'add') continue
          const { data } = await supabase
            .from('plan_items')
            .select('id')
            .eq('id', change.itemId)
            .eq('user_id', ctx.profileId)
            .maybeSingle()
          if (!data) return { error: ACTION_COPY.ownership }
        }
        const row = await insertProposal(supabase, {
          userId: ctx.profileId,
          kind: 'planner',
          payload: { summary, changes },
        })
        return {
          kind: 'planner-proposal',
          proposalId: row.id,
          status: row.status,
          summary,
          changes,
        }
      },
    }),
    proposeYearRework: tool({
      description: 'Propose changes to future Blueprint weeks after a life change. Past weeks stay untouched. If weeks are omitted, current future weeks are returned so a proposal can be drafted.',
      inputSchema: yearReworkInputSchema,
      execute: async ({ lifeChange, weeks }) => {
        const current = await currentWeeks(ctx.profileId, ctx.today)
        if (!current) return { error: 'No ready Blueprint is available to rework.' }
        const future = current.weeks.filter((w) => w.endDate >= ctx.today)
        if (!weeks || weeks.length === 0) {
          return {
            kind: 'year-rework-draft',
            lifeChange,
            planYear: current.planYear,
            currentVersion: current.version,
            futureWeeks: future.map((w) => ({
              weekNumber: w.weekNumber,
              startDate: w.startDate,
              endDate: w.endDate,
              theme: w.theme,
              intentions: w.intentions,
              energyType: w.energyType,
              cosmicContext: w.cosmicContext,
            })),
            note: 'Past weeks stay as they are. Draft changes only for weeks that have not ended, then call this tool again with those weeks.',
          }
        }
        const supabase = await createServerSupabase()
        const used = await countReworksThisMonth(supabase, ctx.profileId)
        if (used >= REWORK_MONTHLY_LIMIT) return { error: ACTION_COPY.limitRework }
        const allowed = new Set(future.map((w) => w.weekNumber))
        const safeWeeks = weeks.filter((w) => allowed.has(w.weekNumber))
        if (safeWeeks.length === 0) return { error: 'Only weeks that have not ended can change.' }
        const row = await insertProposal(supabase, {
          userId: ctx.profileId,
          kind: 'year_rework',
          payload: {
            lifeChange,
            planYear: current.planYear,
            previousVersion: current.version,
            weeks: safeWeeks,
            futurePreview: future
              .filter((w) => safeWeeks.some((p) => p.weekNumber === w.weekNumber))
              .map((w) => ({
                weekNumber: w.weekNumber,
                startDate: w.startDate,
                endDate: w.endDate,
                theme: w.theme,
                proposedTheme: safeWeeks.find((p) => p.weekNumber === w.weekNumber)?.theme ?? w.theme,
              })),
          },
        })
        return {
          kind: 'year-rework',
          proposalId: row.id,
          status: row.status,
          lifeChange,
          planYear: current.planYear,
          previousVersion: current.version,
          weeks: safeWeeks,
        }
      },
    }),
  }
}
