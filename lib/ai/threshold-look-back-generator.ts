import 'server-only'

import { generateText, Output } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { z } from 'zod'

import {
  assembleThresholdLookBackSystemPrompt,
  assembleThresholdLookBackUserPrompt,
  type ThresholdLookBackSources,
} from './threshold-look-back-system-prompt'
import { sanitizePeriodReviewOutput } from '@/lib/period-review/sanitize-output'
import { recordUsage } from './usage'
import type { LookBackReading } from '@/lib/threshold/look-back'

const MODEL_ID = 'claude-sonnet-4-6'

const schema = z.object({
  summary: z.string().min(10).max(900),
  moments: z.array(z.object({ date: z.string(), line: z.string().min(2).max(300) })).max(6),
  sky: z.string().max(500),
  question: z.string().min(5).max(300),
})

export async function generateThresholdLookBack(userId: string, src: ThresholdLookBackSources): Promise<LookBackReading> {
  const { output, usage } = await generateText({
    model: anthropic(MODEL_ID),
    output: Output.object({ schema }),
    system: assembleThresholdLookBackSystemPrompt(),
    prompt: assembleThresholdLookBackUserPrompt(src),
    maxOutputTokens: 900,
    temperature: 0.6,
    abortSignal: AbortSignal.timeout(60_000),
  })

  await recordUsage({ userId, feature: 'period_review', model: MODEL_ID, messages: 1, inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0 })

  const clean = sanitizePeriodReviewOutput
  // A moment must carry the date of a record it was given; anything else is dropped.
  const dates = new Set(src.records.map((r) => r.date))
  const moments = output.moments
    .filter((m) => dates.has(m.date))
    .slice(0, 4)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((m) => ({ date: m.date, line: clean(m.line) }))
  return {
    summary: clean(output.summary),
    moments,
    sky: output.sky.trim() && src.sky.length ? clean(output.sky) : null,
    question: clean(output.question),
    basis: moments.length ? 'record' : 'sky',
  }
}
