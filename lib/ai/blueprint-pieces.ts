/**
 * blueprint-pieces.ts
 *
 * Writes a blueprint in five calls instead of one: the frame (year theme and
 * summary, four quarters, the year's push and rest periods), then the months
 * and weeks of each quarter, the four quarters side by side.
 *
 * Why: a single call wrote ~16,000 tokens and took ~230 s against a 290 s
 * limit, so a slow response timed out or came back cut off, and nothing
 * retried. Each piece here takes about a minute, is checked against a schema,
 * and is retried alone when it fails.
 *
 * This file calls the model and checks the pieces. Prompt text lives in
 * blueprint-system-prompt.ts; DB reads and writes stay in blueprint-generator.ts.
 */

import 'server-only'
import { generateObject, NoObjectGeneratedError, type ModelMessage } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { z } from 'zod'

import {
  assembleBlueprintContext,
  assembleBlueprintFramePrompt,
  assembleBlueprintQuarterPrompt,
  type BlueprintPromptContext,
  type BlueprintQuarterNumber,
} from './blueprint-system-prompt'
import { assembleBlueprintPieces, type BlueprintFrame, type BlueprintQuarterPiece } from './blueprint-assembly'
import type { BlueprintOutput } from '@/types/blueprint'

export const BLUEPRINT_MODEL_ID = 'claude-sonnet-4-6'

// ─── Schemas ──────────────────────────────────────────────────────────────

const PeriodSchema = z.object({
  startDate: z.string().describe('YYYY-MM-DD'),
  endDate: z.string().describe('YYYY-MM-DD'),
  reason: z.string(),
})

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
  pushPeriods: z.array(PeriodSchema),
  restPeriods: z.array(PeriodSchema),
})

// Week dates and month names are filled in from the week grid afterwards, so
// the model doesn't spend tokens on them (or get them wrong).
const QuarterPieceSchema = z.object({
  months: z.array(
    z.object({
      month: z.number().int(),
      theme: z.string(),
      intentions: z.array(z.string()),
      keyTransits: z.array(z.string()),
      moonPhases: z.array(
        z.object({
          phase: z.enum(['new', 'first-quarter', 'full', 'last-quarter']),
          date: z.string().describe('YYYY-MM-DD'),
          significance: z.string(),
        }),
      ),
      energyArc: z.string(),
    }),
  ),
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

// ─── Time budget ──────────────────────────────────────────────────────────

/** The longest the frame may take; the quarters get whatever is left. */
const FRAME_CAP_MS = 100_000
/** Below this, a retry can't finish, so don't start one. */
const MIN_ATTEMPT_MS = 45_000
const MAX_ATTEMPTS = 2

interface PieceCall<T> {
  label: string
  schema: z.ZodType<T>
  messages: ModelMessage[]
  maxOutputTokens: number
  /** Epoch ms by which the piece must be done. */
  deadline: number
  capMs?: number
  /** Throws when the piece is well-formed but incomplete; triggers a retry. */
  check: (value: T) => void
  log: (msg: string) => void
}

async function writePiece<T>(call: PieceCall<T>): Promise<T> {
  let lastError = 'no attempt was made'
  let correction = ''

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const remaining = call.deadline - Date.now()
    if (remaining < MIN_ATTEMPT_MS) {
      lastError = `${lastError} (no time left to retry)`
      break
    }
    const timeoutMs = Math.min(call.capMs ?? remaining, remaining)
    const started = Date.now()

    const messages = correction
      ? [...call.messages, { role: 'user' as const, content: correction }]
      : call.messages

    try {
      const { object, usage } = await generateObject({
        model: anthropic(BLUEPRINT_MODEL_ID),
        schema: call.schema,
        messages,
        maxOutputTokens: call.maxOutputTokens,
        temperature: 0.7,
        // The SDK retries rate limits, overloads and 5xx with backoff on its own.
        maxRetries: 2,
        abortSignal: AbortSignal.timeout(timeoutMs),
      })
      call.check(object)
      call.log(
        `${call.label} ok in ${Math.round((Date.now() - started) / 1000)}s (attempt ${attempt}, usage ${JSON.stringify(usage)})`,
      )
      return object
    } catch (err) {
      lastError = NoObjectGeneratedError.isInstance(err)
        ? 'the response did not match the required structure'
        : err instanceof Error
          ? err.message
          : String(err)
      call.log(`${call.label} attempt ${attempt} failed after ${Math.round((Date.now() - started) / 1000)}s: ${lastError}`)
      correction = `The previous attempt at this part was rejected: ${lastError}. Write the complete part again.`
    }
  }

  throw new Error(`Blueprint ${call.label} failed: ${lastError}`)
}

// ─── Orchestration ────────────────────────────────────────────────────────

export interface WriteBlueprintOptions {
  systemPrompt: string
  context: BlueprintPromptContext
  /** Epoch ms by which every piece must be written. */
  deadline: number
  log: (msg: string) => void
}

export async function writeBlueprintInPieces(opts: WriteBlueprintOptions): Promise<BlueprintOutput> {
  const { systemPrompt, context, deadline, log } = opts

  // The same opening for every call, marked for caching: the frame writes the
  // cache, the four quarter calls read it at a tenth of the price.
  const shared: ModelMessage[] = [
    { role: 'system', content: systemPrompt },
    {
      role: 'system',
      content: assembleBlueprintContext(context),
      providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } },
    },
  ]

  const frame: BlueprintFrame = await writePiece({
    label: 'frame',
    schema: FrameSchema,
    messages: [...shared, { role: 'user', content: assembleBlueprintFramePrompt(context) }],
    maxOutputTokens: 6_000,
    deadline,
    capMs: FRAME_CAP_MS,
    check: (value) => assembleBlueprintPieces.checkFrame(value),
    log,
  })

  const quarterNumbers: BlueprintQuarterNumber[] = [1, 2, 3, 4]
  const pieces = await Promise.all(
    quarterNumbers.map(
      (quarter): Promise<BlueprintQuarterPiece> =>
        writePiece({
          label: `quarter ${quarter}`,
          schema: QuarterPieceSchema,
          messages: [...shared, { role: 'user', content: assembleBlueprintQuarterPrompt(context, frame, quarter) }],
          maxOutputTokens: 8_000,
          deadline,
          check: (value) => assembleBlueprintPieces.checkQuarter(value, quarter, context.startDate, context.planYear),
          log,
        }),
    ),
  )

  return assembleBlueprintPieces.assemble(frame, pieces, context.startDate, context.planYear)
}
