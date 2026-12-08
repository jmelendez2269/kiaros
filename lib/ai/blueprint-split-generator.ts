/**
 * blueprint-split-generator.ts
 *
 * Writes a Blueprint in five smaller calls instead of one long one (behind
 * KIAROS_BLUEPRINT_SPLIT): a frame call for the year, quarters and months,
 * then one call per quarter for its weeks, in parallel. Each call is a
 * fraction of the old single response, so the whole run fits well inside the
 * 300 s function limit and a failed part is retried alone.
 *
 * What code decides, not the model: week numbers and dates, month names, moon
 * phase dates and phases, and the year's push and rest periods (taken from the
 * quarters). The model writes the text around them. Prompt text lives in
 * blueprint-system-prompt.ts; this file only calls, checks and merges.
 *
 * No prompt caching: the frame and week calls need different output schemas,
 * and a schema change invalidates the cache, while the four week calls run at
 * the same time, so none could read what another is still writing.
 */

import { generateObject, NoObjectGeneratedError } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { z } from 'zod'

import {
  assembleBlueprintContext,
  assembleBlueprintFrameInstructions,
  assembleBlueprintQuarterInstructions,
  generateWeekList,
  type BlueprintMonthMoons,
  type BlueprintPromptContext,
  type BlueprintQuarterBrief,
} from './blueprint-system-prompt'
import type { BlueprintOutput, MonthBlueprint, MoonPhase, PeriodRange, QuarterBlueprint, WeekBlueprint } from '@/types/blueprint'

export const BLUEPRINT_SPLIT_MODEL = 'claude-sonnet-4-6' as const

/** Everything, compute and DB write included, has to finish inside the 300 s function. */
const OVERALL_DEADLINE_MS = 280_000
/** Kept back from every call's timeout for merging and the DB write. */
const RESERVE_MS = 10_000
const FRAME_TIMEOUT_MS = 150_000
const QUARTER_TIMEOUT_MS = 110_000
/** A retry starts only if this much time is left: the frame retry must leave room for the week calls. */
const FRAME_RETRY_MIN_MS = 150_000
const QUARTER_RETRY_MIN_MS = 60_000

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// Shape only: structured outputs accept no length or count limits, so those are checked below.
const PeriodSchema = z.object({ startDate: z.string(), endDate: z.string(), reason: z.string() })

const FrameSchema = z.object({
  yearTheme: z.string(),
  yearSummary: z.string(),
  quarters: z.array(
    z.object({
      quarter: z.number().int(),
      theme: z.string(),
      intention: z.string(),
      focusAreas: z.array(z.string()),
      cosmicHighlights: z.array(z.string()),
      pushPeriods: z.array(PeriodSchema),
      restPeriods: z.array(PeriodSchema),
    }),
  ),
  months: z.array(
    z.object({
      month: z.number().int(),
      theme: z.string(),
      intentions: z.array(z.string()),
      keyTransits: z.array(z.string()),
      moonPhases: z.array(z.object({ date: z.string(), significance: z.string() })),
      energyArc: z.string(),
    }),
  ),
})
type FrameDraft = z.infer<typeof FrameSchema>

const WeeksSchema = z.object({
  weeks: z.array(
    z.object({
      weekNumber: z.number().int(),
      theme: z.string(),
      intentions: z.array(z.string()),
      energyType: z.enum(['push', 'rest', 'reflect', 'initiate']),
      cosmicContext: z.string(),
      goalCategoryFocus: z.array(z.string()),
    }),
  ),
})
type WeekDraft = z.infer<typeof WeeksSchema>['weeks'][number]

// Generous ceilings: they catch a runaway field, not a long-ish sentence.
const MAX_CHARS = { short: 140, sentence: 400, summary: 1_200 } as const

class BlueprintPartError extends Error {
  readonly issues: string[]
  constructor(issues: string[]) {
    super(issues.join('; '))
    this.name = 'BlueprintPartError'
    this.issues = issues
  }
}

interface CallUsage { inputTokens: number; outputTokens: number }

export interface SplitBlueprintResult {
  blueprint: BlueprintOutput
  usage: CallUsage
}

interface SplitOptions {
  ctx: BlueprintPromptContext
  systemPrompt: string
  /** Date.now() when the whole generation began, so the deadline counts compute and DB reads. */
  startedAt: number
  log: (msg: string) => void
}

// ─── Facts from code ─────────────────────────────────────────────────────

function quarterOfDate(date: string): number {
  return Math.ceil(Number(date.slice(5, 7)) / 3)
}

function monthMoonsFor(ctx: BlueprintPromptContext): BlueprintMonthMoons[] {
  const prefix = `${ctx.planYear}-`
  return MONTH_NAMES.map((name, index) => {
    const mm = String(index + 1).padStart(2, '0')
    return {
      month: index + 1,
      name,
      // The same new and full moons the one-call prompt lists.
      phases: ctx.ephemeris.moonPhases
        .filter((p) => (p.phase === 'new' || p.phase === 'full') && p.date.startsWith(`${prefix}${mm}-`))
        .map((p) => ({ date: p.date, phase: p.phase, sign: p.sign })),
    }
  })
}

// ─── Checks ──────────────────────────────────────────────────────────────

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function textIssue(value: string, label: string, max: number): string | null {
  const length = value.trim().length
  if (length === 0) return `${label} is empty`
  return length > max ? `${label} is ${length} characters; keep it under ${max}` : null
}

function countIssue(list: readonly unknown[], label: string, min: number, max: number): string | null {
  if (list.length < min || list.length > max) {
    return min === max ? `${label} has ${list.length} items; it needs exactly ${min}` : `${label} has ${list.length} items; it needs ${min}–${max}`
  }
  return null
}

function keysetIssue(found: readonly number[], expected: readonly number[], label: string): string | null {
  const counts = new Map<number, number>()
  for (const key of found) counts.set(key, (counts.get(key) ?? 0) + 1)
  const missing = expected.filter((key) => !counts.has(key))
  const extra = [...counts.keys()].filter((key) => !expected.includes(key))
  const repeated = [...counts.entries()].filter(([, n]) => n > 1).map(([key]) => key)
  if (missing.length === 0 && extra.length === 0 && repeated.length === 0) return null
  return [
    `${label} must be exactly ${expected[0]}–${expected[expected.length - 1]}, once each`,
    missing.length ? `missing ${missing.join(', ')}` : '',
    extra.length ? `not asked for ${extra.join(', ')}` : '',
    repeated.length ? `repeated ${repeated.join(', ')}` : '',
  ].filter(Boolean).join('; ')
}

function periodIssues(periods: readonly PeriodRange[], label: string, quarter: number, planYear: number): string[] {
  return periods.flatMap((period, index) => {
    const name = `${label} ${index + 1}`
    if (!ISO_DATE.test(period.startDate) || !ISO_DATE.test(period.endDate)) return [`${name} dates must be YYYY-MM-DD`]
    const issues: string[] = []
    if (period.startDate > period.endDate) issues.push(`${name} ends before it starts`)
    if (!period.startDate.startsWith(`${planYear}-`) || quarterOfDate(period.startDate) !== quarter) {
      issues.push(`${name} must start inside quarter ${quarter} of ${planYear} (it starts ${period.startDate})`)
    }
    if (period.endDate > `${planYear}-12-31`) issues.push(`${name} must end by ${planYear}-12-31`)
    const reason = textIssue(period.reason, `${name} reason`, MAX_CHARS.sentence)
    if (reason) issues.push(reason)
    return issues
  })
}

function throwIfIssues(issues: Array<string | null>) {
  const found = issues.filter((issue): issue is string => issue !== null)
  if (found.length > 0) throw new BlueprintPartError(found)
}

function knownGoalNames(ctx: BlueprintPromptContext, names: readonly string[], dropped: Set<string>): string[] {
  if (ctx.goals.length === 0) return []
  const known = new Map(ctx.goals.map((goal) => [goal.name.trim().toLowerCase(), goal.name]))
  return names.flatMap((name) => {
    const match = known.get(name.trim().toLowerCase())
    if (!match) dropped.add(name)
    return match ? [match] : []
  })
}

function checkFrame(frame: FrameDraft, moons: BlueprintMonthMoons[], planYear: number): FrameDraft {
  const issues: Array<string | null> = [
    textIssue(frame.yearTheme, 'yearTheme', MAX_CHARS.short),
    textIssue(frame.yearSummary, 'yearSummary', MAX_CHARS.summary),
    keysetIssue(frame.quarters.map((q) => q.quarter), [1, 2, 3, 4], 'quarters'),
    keysetIssue(frame.months.map((m) => m.month), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'months'),
  ]
  for (const q of frame.quarters) {
    const label = `quarter ${q.quarter}`
    issues.push(
      textIssue(q.theme, `${label} theme`, MAX_CHARS.short),
      textIssue(q.intention, `${label} intention`, MAX_CHARS.sentence),
      countIssue(q.cosmicHighlights, `${label} cosmicHighlights`, 2, 4),
      ...q.cosmicHighlights.map((h, i) => textIssue(h, `${label} cosmicHighlight ${i + 1}`, MAX_CHARS.short)),
      ...periodIssues(q.pushPeriods, `${label} push period`, q.quarter, planYear),
      ...periodIssues(q.restPeriods, `${label} rest period`, q.quarter, planYear),
    )
  }
  for (const m of frame.months) {
    const label = MONTH_NAMES[m.month - 1] ?? `month ${m.month}`
    const expectedDates = moons.find((moon) => moon.month === m.month)?.phases.map((p) => p.date) ?? []
    const gotDates = m.moonPhases.map((p) => p.date)
    const datesMatch = gotDates.length === expectedDates.length && expectedDates.every((date) => gotDates.includes(date))
    issues.push(
      textIssue(m.theme, `${label} theme`, MAX_CHARS.short),
      textIssue(m.energyArc, `${label} energyArc`, MAX_CHARS.sentence),
      countIssue(m.intentions, `${label} intentions`, 2, 3),
      ...m.intentions.map((t, i) => textIssue(t, `${label} intention ${i + 1}`, MAX_CHARS.short)),
      countIssue(m.keyTransits, `${label} keyTransits`, 0, 4),
      datesMatch ? null : `${label} moonPhases must be exactly the dates ${expectedDates.join(', ') || '(none)'}, one significance each (got ${gotDates.join(', ') || 'none'})`,
      ...m.moonPhases.map((p) => textIssue(p.significance, `${label} moon ${p.date} significance`, MAX_CHARS.sentence)),
    )
  }
  throwIfIssues(issues)
  return frame
}

function checkWeeks(weeks: readonly WeekDraft[], expected: readonly number[]): WeekDraft[] {
  const issues: Array<string | null> = [keysetIssue(weeks.map((w) => w.weekNumber), expected, 'weekNumber values')]
  for (const w of weeks) {
    const label = `week ${w.weekNumber}`
    issues.push(
      textIssue(w.theme, `${label} theme`, MAX_CHARS.short),
      textIssue(w.cosmicContext, `${label} cosmicContext`, MAX_CHARS.sentence),
      countIssue(w.intentions, `${label} intentions`, 2, 3),
      ...w.intentions.map((t, i) => textIssue(t, `${label} intention ${i + 1}`, MAX_CHARS.short)),
    )
  }
  throwIfIssues(issues)
  return [...weeks]
}

// ─── Calls ───────────────────────────────────────────────────────────────

function describeError(error: unknown): string {
  if (error instanceof BlueprintPartError) return `It had these problems: ${error.issues.slice(0, 12).join('; ')}.`
  if (NoObjectGeneratedError.isInstance(error)) {
    return error.finishReason === 'length'
      ? 'It was cut off before it finished. Keep every field inside the length limits.'
      : 'It did not match the required structure.'
  }
  return error instanceof Error ? error.message : String(error)
}

export async function generateSplitBlueprint(opts: SplitOptions): Promise<SplitBlueprintResult> {
  const { ctx, systemPrompt, startedAt, log } = opts
  const remaining = () => startedAt + OVERALL_DEADLINE_MS - Date.now()
  const usage: CallUsage = { inputTokens: 0, outputTokens: 0 }
  const context = assembleBlueprintContext(ctx)
  const moons = monthMoonsFor(ctx)

  async function part<T>(
    label: string,
    capMs: number,
    retryMinMs: number,
    run: (correction: string, timeoutMs: number) => Promise<T>,
  ): Promise<T> {
    let correction = ''
    for (let attempt = 1; ; attempt += 1) {
      const timeoutMs = Math.min(capMs, remaining() - RESERVE_MS)
      if (timeoutMs < 20_000) throw new Error(`Blueprint ${label}: not enough time left to write it`)
      const began = Date.now()
      try {
        const value = await run(correction, timeoutMs)
        log(`${label} ok in ${Math.round((Date.now() - began) / 1000)}s (attempt ${attempt})`)
        return value
      } catch (error) {
        const reason = describeError(error)
        log(`${label} attempt ${attempt} rejected after ${Math.round((Date.now() - began) / 1000)}s: ${reason}`)
        if (attempt >= 2 || remaining() < retryMinMs) throw new Error(`Blueprint ${label} failed: ${reason}`)
        correction = `CORRECTION: your previous answer was rejected. ${reason} Return a complete corrected answer.`
      }
    }
  }

  async function call<S extends z.ZodTypeAny>(schema: S, instructions: string, maxOutputTokens: number, timeoutMs: number) {
    const response = await generateObject({
      model: anthropic(BLUEPRINT_SPLIT_MODEL),
      schema,
      system: systemPrompt,
      prompt: `${context}\n\n${instructions}`,
      maxOutputTokens,
      temperature: 0.7,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(timeoutMs),
    })
    usage.inputTokens += response.usage.inputTokens ?? 0
    usage.outputTokens += response.usage.outputTokens ?? 0
    return response.object as z.infer<S>
  }

  // ── 1. Frame: year, quarters, months ──
  const frame = await part('frame', FRAME_TIMEOUT_MS, FRAME_RETRY_MIN_MS, async (correction, timeoutMs) =>
    checkFrame(await call(FrameSchema, assembleBlueprintFrameInstructions(ctx, moons, correction), 10_000, timeoutMs), moons, ctx.planYear),
  )

  // ── 2. Weeks, one call per quarter, in parallel ──
  const grid = generateWeekList(ctx.startDate, ctx.planYear).map((w) => ({ weekNumber: w.weekNumber, startDate: w.start, endDate: w.end }))
  const quarters = [...frame.quarters].sort((a, b) => a.quarter - b.quarter)
  const monthsByNumber = new Map(frame.months.map((m) => [m.month, m]))

  const weekParts = await Promise.all(
    quarters.map((q) => {
      const weeks = grid.filter((w) => quarterOfDate(w.startDate) === q.quarter)
      const brief: BlueprintQuarterBrief = {
        quarter: q.quarter,
        yearTheme: frame.yearTheme,
        yearSummary: frame.yearSummary,
        theme: q.theme,
        intention: q.intention,
        focusAreas: q.focusAreas,
        cosmicHighlights: q.cosmicHighlights,
        pushPeriods: q.pushPeriods,
        restPeriods: q.restPeriods,
        months: [1, 2, 3].map((offset) => {
          const number = (q.quarter - 1) * 3 + offset
          const month = monthsByNumber.get(number)
          return { month: number, name: MONTH_NAMES[number - 1], theme: month?.theme ?? '', energyArc: month?.energyArc ?? '' }
        }),
        neighbours: quarters.filter((other) => other.quarter !== q.quarter).map((other) => ({ quarter: other.quarter, theme: other.theme })),
        weeks,
      }
      const expected = weeks.map((w) => w.weekNumber)
      return part(`quarter ${q.quarter} weeks`, QUARTER_TIMEOUT_MS, QUARTER_RETRY_MIN_MS, async (correction, timeoutMs) => {
        const drafted = await call(WeeksSchema, assembleBlueprintQuarterInstructions(ctx, brief, correction), 6_000, timeoutMs)
        return checkWeeks(drafted.weeks, expected)
      })
    }),
  )

  // ── 3. Merge into the stored shape ──
  const dropped = new Set<string>()
  const weekDrafts = new Map(weekParts.flat().map((w) => [w.weekNumber, w]))
  const weeks: WeekBlueprint[] = grid.map((cell) => {
    const draft = weekDrafts.get(cell.weekNumber)
    if (!draft) throw new Error(`Blueprint week ${cell.weekNumber} is missing after merge`)
    return {
      weekNumber: cell.weekNumber,
      startDate: cell.startDate,
      endDate: cell.endDate,
      theme: draft.theme.trim(),
      intentions: draft.intentions.map((t) => t.trim()),
      energyType: draft.energyType,
      cosmicContext: draft.cosmicContext.trim(),
      goalCategoryFocus: knownGoalNames(ctx, draft.goalCategoryFocus, dropped),
    }
  })

  const quarterOut: QuarterBlueprint[] = quarters.map((q) => ({
    quarter: q.quarter,
    theme: q.theme.trim(),
    intention: q.intention.trim(),
    focusAreas: knownGoalNames(ctx, q.focusAreas, dropped),
    cosmicHighlights: q.cosmicHighlights.map((h) => h.trim()),
    pushPeriods: q.pushPeriods,
    restPeriods: q.restPeriods,
  }))

  const months: MonthBlueprint[] = moons.map((moon) => {
    const m = monthsByNumber.get(moon.month)
    if (!m) throw new Error(`Blueprint month ${moon.month} is missing after merge`)
    const significance = new Map(m.moonPhases.map((p) => [p.date, p.significance.trim()]))
    return {
      month: moon.month,
      name: moon.name,
      theme: m.theme.trim(),
      intentions: m.intentions.map((t) => t.trim()),
      keyTransits: m.keyTransits.map((t) => t.trim()),
      moonPhases: moon.phases.map((p) => ({ phase: p.phase as MoonPhase, date: p.date, significance: significance.get(p.date) ?? '' })),
      energyArc: m.energyArc.trim(),
    }
  })

  if (dropped.size > 0) log(`dropped goal names not in the member's areas: ${[...dropped].join(', ')}`)

  const byStart = (a: PeriodRange, b: PeriodRange) => a.startDate.localeCompare(b.startDate)
  return {
    blueprint: {
      yearTheme: frame.yearTheme.trim(),
      yearSummary: frame.yearSummary.trim(),
      quarters: quarterOut,
      months,
      weeks,
      pushPeriods: quarterOut.flatMap((q) => q.pushPeriods).sort(byStart),
      restPeriods: quarterOut.flatMap((q) => q.restPeriods).sort(byStart),
    },
    usage,
  }
}
