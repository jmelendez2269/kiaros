import 'server-only'

import { anthropic } from '@ai-sdk/anthropic'
import { generateText, Output, type UserContent } from 'ai'
import { z } from 'zod'
import { KAIROS_READ_MAX, READING_CARDS_MAX, tarotCardSchema, type ReadingPhotoType, type ReadingSource, type TarotCard } from '@/lib/journal/reading-import'
import { buildKairosReadSystemPrompt } from './kairos-read-system-prompt'
import { BRAND } from '@/lib/brand'

export const KAIROS_READ_MODEL = 'claude-sonnet-4-6'

const kairosReadSchema = z.object({
  cards: z.array(tarotCardSchema).max(READING_CARDS_MAX),
  read: z.string().trim().min(1).max(KAIROS_READ_MAX),
  note: z.string().trim().max(400).optional(),
})

export type KairosReadResult =
  | {
      success: true
      data: { cards: TarotCard[]; read: string; note: string | null }
      usage: { inputTokens: number; outputTokens: number }
    }
  | { success: false; error: string }

/** Kairos's own read of a brought-in reading. Nothing is saved here. */
export async function generateKairosRead(params: {
  source: ReadingSource
  userPrompt: string
  photo: { data: Uint8Array; mediaType: ReadingPhotoType } | null
}): Promise<KairosReadResult> {
  const content: UserContent = [{ type: 'text', text: params.userPrompt }]
  if (params.photo) content.push({ type: 'image', image: params.photo.data, mediaType: params.photo.mediaType })

  try {
    const result = await generateText({
      model: anthropic(KAIROS_READ_MODEL),
      output: Output.object({ schema: kairosReadSchema }),
      system: buildKairosReadSystemPrompt(params.source),
      messages: [{ role: 'user', content }],
      maxOutputTokens: 1800,
      temperature: 0.6,
      abortSignal: AbortSignal.timeout(80_000),
    })
    return {
      success: true,
      data: { cards: result.output.cards, read: result.output.read, note: result.output.note?.trim() || null },
      usage: { inputTokens: result.usage.inputTokens ?? 0, outputTokens: result.usage.outputTokens ?? 0 },
    }
  } catch (error) {
    console.error('[kairos-read] generation failed:', error)
    return { success: false, error: `${BRAND.product} could not read this just now. Please try again in a moment.` }
  }
}
