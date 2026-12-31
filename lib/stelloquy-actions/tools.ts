import 'server-only'
import { tool } from 'ai'
import type { NatalChart } from '@/types/blueprint'
import { ACTION_COPY } from './copy'
import { calculateSkyForDate } from './sky'
import { skyTimeline } from './timeline'
import { findIntentionWindows } from './windows'
import { dateFinderContext } from '@/lib/timing/service'
import {
  currentBlueprintWeeks,
  enrichPlannerChanges,
  insertProposal,
} from './proposals'
import { previewWeekChanges } from './rework'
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

/** Scores windows with the Find a good time engine, for the member's place and chart. */
export async function intentionWindowsForTool(
  ctx: ActionToolContext,
  input: { intention: string; start: string; end: string },
) {
  const place = await dateFinderContext()
  if (!place) return { error: 'Your birth details are needed before windows can be suggested.' }
  return findIntentionWindows({
    ...input,
    now: place.now,
    lat: place.lat,
    lng: place.lng,
    timeZone: place.timeZone,
    natalChart: ctx.natalChart ?? place.natalChart,
  })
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
    description: 'Suggest a few windows for an intention with the same timing as Find a good time. Reasons are listed. No scores.',
    inputSchema: windowInputSchema,
    execute: async ({ intention, start, end }) => intentionWindowsForTool(ctx, { intention, start, end }),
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
      description: 'Create a planner proposal to add, move, or set aside items. Nothing changes until the member approves. Use planner item ids from the prompt.',
      inputSchema: plannerProposalInputSchema,
      execute: async ({ summary, changes }) => {
        const supabase = await createServerSupabase()
        const consent = await loadStelloquyConsent(supabase)
        try {
          const stored = await enrichPlannerChanges(supabase, ctx.profileId, changes, consent.plans)
          const row = await insertProposal(ctx.profileId, {
            kind: 'planner',
            payload: { summary, changes: stored },
          })
          return {
            kind: 'planner-proposal',
            proposalId: row.id,
            status: row.status,
            summary,
            changes: stored,
          }
        } catch (error) {
          return { error: error instanceof Error ? error.message : ACTION_COPY.ownership }
        }
      },
    }),
    proposeYearRework: tool({
      description: 'Propose changes to future Blueprint weeks after a life change. Past weeks stay untouched. If weeks are omitted, current future weeks are returned so a proposal can be drafted. Each week patch needs theme, intentions, energyType and cosmicContext.',
      inputSchema: yearReworkInputSchema,
      execute: async ({ lifeChange, weeks }) => {
        const current = await currentBlueprintWeeks(ctx.profileId)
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
          }
        }
        const allowed = new Set(future.map((w) => w.weekNumber))
        const safeWeeks = weeks.filter((w) => allowed.has(w.weekNumber))
        if (safeWeeks.length === 0) return { error: 'Only weeks that have not ended can change.' }
        try {
          const row = await insertProposal(ctx.profileId, {
            kind: 'year_rework',
            payload: {
              lifeChange,
              planYear: current.planYear,
              previousVersion: current.version,
              weeks: safeWeeks,
              preview: previewWeekChanges(future, safeWeeks),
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
            preview: previewWeekChanges(future, safeWeeks),
          }
        } catch (error) {
          return { error: error instanceof Error ? error.message : ACTION_COPY.limitRework }
        }
      },
    }),
  }
}
