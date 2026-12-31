import { z } from 'zod'
import { TIMING_INTENTIONS, isTimingIntentionId, type TimingIntentionId } from './intentions'
import type { ReasonBasis } from './copy'

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const MAX_RANGE_DAYS = 45
export const MAX_TITLE = 120
export const MAX_NOTE = 400
export const WAKING_START = 7 * 60
export const WAKING_END = 23 * 60

export const OUTCOMES = ['well', 'mixed', 'hard', 'skipped'] as const
export type Outcome = (typeof OUTCOMES)[number]

export const SLOTS = ['strongest', 'soonest', 'also', 'workable', 'tonight'] as const
export type Slot = (typeof SLOTS)[number]

export const TIERS = ['Strong', 'Good', 'Workable', 'Gentle'] as const
export type Tier = (typeof TIERS)[number]

export interface TimingReason {
  text: string
  basis: ReasonBasis
}

export interface SuggestedWindow {
  id: string
  slot: Slot
  date: string
  startMinute: number
  durationMinutes: number
  startIso: string
  endIso: string
  whenLabel: string
  hourLabel: string
  tier: Tier
  reasonsFor: TimingReason[]
  reasonsAgainst: TimingReason[]
  adaptation: string | null
  caution: boolean
}

export interface FindResult {
  intentionId: TimingIntentionId
  intentionLabel: string
  classifiedFromTitle: boolean
  windows: SuggestedWindow[]
  notes: string[]
  tuningNotes: string[]
  medicalBlocked: boolean
}

export interface SavedChoice {
  id: string
  intention_id: string
  title: string | null
  item_date: string
  start_minute: number
  duration_minutes: number
  window_start: string
  window_end: string
  hour_ruler: string
  slot: string
  tier: string
  reasons: { for: TimingReason[]; against: TimingReason[] }
  plan_item_id: string | null
  outcome: Outcome | null
  outcome_note: string | null
  created_at: string
}

export const findSchema = z.object({
  intention: z.string().optional(),
  title: z.string().trim().max(MAX_TITLE).optional(),
  from: z.string().regex(DATE_RE),
  to: z.string().regex(DATE_RE),
  personalTuning: z.boolean().optional(),
})

export const chooseSchema = z.object({
  intention: z.string(),
  title: z.string().trim().max(MAX_TITLE).optional(),
  from: z.string().regex(DATE_RE),
  to: z.string().regex(DATE_RE),
  windowId: z.string().min(8).max(40),
  addToPlanner: z.boolean(),
  personalTuning: z.boolean().optional(),
})

export const outcomeSchema = z.object({
  id: z.string().uuid(),
  outcome: z.enum(OUTCOMES),
  note: z.string().trim().max(MAX_NOTE).optional(),
})

export const tuningSchema = z.object({
  personalTuning: z.boolean(),
})

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function rangeDates(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

export function parseIntention(value: string | undefined): TimingIntentionId | null {
  return value && isTimingIntentionId(value) ? value : null
}

export function intentionOptions() {
  return TIMING_INTENTIONS.map((i) => ({ id: i.id, label: i.label }))
}

export function publicWindow(w: SuggestedWindow): SuggestedWindow {
  return {
    id: w.id,
    slot: w.slot,
    date: w.date,
    startMinute: w.startMinute,
    durationMinutes: w.durationMinutes,
    startIso: w.startIso,
    endIso: w.endIso,
    whenLabel: w.whenLabel,
    hourLabel: w.hourLabel,
    tier: w.tier,
    reasonsFor: w.reasonsFor,
    reasonsAgainst: w.reasonsAgainst,
    adaptation: w.adaptation,
    caution: w.caution,
  }
}
