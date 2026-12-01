import 'server-only'

import { generateText, Output } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { z } from 'zod'

import { assembleCourseLookBackSystemPrompt, assembleCourseLookBackUserPrompt, type CourseLookBackSources } from './course-look-back-system-prompt'
import { sanitizePeriodReviewOutput } from '@/lib/period-review/sanitize-output'
import { recordUsage } from './usage'
import type { CourseLookBack } from '@/types/curriculum'

const MODEL_ID = 'claude-sonnet-4-6'

const schema = z.object({
  summary: z.string().min(10).max(800),
  whatGrew: z.array(z.string().min(2).max(200)).min(1).max(5),
  inYourWords: z.string().max(600),
  nextCourse: z.object({ title: z.string().min(3).max(140), prompt: z.string().min(10).max(800) }),
  nextGoal: z.string().max(200),
})

export async function generateCourseLookBack(userId: string, src: CourseLookBackSources): Promise<CourseLookBack> {
  const { output, usage } = await generateText({
    model: anthropic(MODEL_ID),
    output: Output.object({ schema }),
    system: assembleCourseLookBackSystemPrompt(),
    prompt: assembleCourseLookBackUserPrompt(src),
    maxOutputTokens: 1200,
    temperature: 0.7,
    abortSignal: AbortSignal.timeout(90_000),
  })

  await recordUsage({ userId, feature: 'curriculum', model: MODEL_ID, messages: 1, inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0 })

  const clean = sanitizePeriodReviewOutput
  return {
    generatedAt: new Date().toISOString(),
    sessionsDone: src.sessionsDone,
    sessionsTotal: src.sessionsTotal,
    minutesDone: src.minutesDone,
    entriesRead: src.entries.length,
    summary: clean(output.summary),
    whatGrew: output.whatGrew.map(clean),
    inYourWords: src.entries.length && output.inYourWords.trim() ? clean(output.inYourWords) : null,
    nextCourse: { title: clean(output.nextCourse.title), prompt: output.nextCourse.prompt.trim() },
    nextGoal: output.nextGoal.trim() ? clean(output.nextGoal) : null,
  }
}
