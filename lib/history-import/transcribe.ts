import 'server-only'

import { anthropic } from '@ai-sdk/anthropic'
import { generateText, Output, type UserContent } from 'ai'
import { z } from 'zod'
import { buildHistoryPhotoSystemPrompt, buildHistoryPhotoUserPrompt } from '@/lib/ai/history-import-system-prompt'
import { sniffPhotoType, type ReadingPhotoType } from '@/lib/journal/reading-import'
import { BODY_MAX, PHOTO_MAX_BYTES } from './limits'
import { clip, toIsoDate } from './dates'

export const HISTORY_PHOTO_MODEL = 'claude-haiku-4-5'

const photoSchema = z.object({
  date: z.string().nullable().optional(),
  text: z.string(),
})

export type PhotoReadResult =
  | { success: true; date: string | null; text: string; usage: { inputTokens: number; outputTokens: number } }
  | { success: false; error: string }

export function readPhotoBytes(bytes: Uint8Array): { data: Uint8Array; mediaType: ReadingPhotoType } | { error: string } {
  if (bytes.byteLength === 0) return { error: 'empty' }
  if (bytes.byteLength > PHOTO_MAX_BYTES) return { error: 'large' }
  const mediaType = sniffPhotoType(bytes)
  if (!mediaType) return { error: 'type' }
  return { data: bytes, mediaType }
}

export async function transcribeNotebookPhoto(photo: {
  data: Uint8Array
  mediaType: ReadingPhotoType
}): Promise<PhotoReadResult> {
  const content: UserContent = [
    { type: 'text', text: buildHistoryPhotoUserPrompt() },
    { type: 'image', image: photo.data, mediaType: photo.mediaType },
  ]
  try {
    const result = await generateText({
      model: anthropic(HISTORY_PHOTO_MODEL),
      output: Output.object({ schema: photoSchema }),
      system: buildHistoryPhotoSystemPrompt(),
      messages: [{ role: 'user', content }],
      maxOutputTokens: 2500,
      temperature: 0,
      abortSignal: AbortSignal.timeout(50_000),
    })
    const text = clip(result.output.text ?? '', BODY_MAX)
    return {
      success: true,
      date: toIsoDate(result.output.date ?? null),
      text,
      usage: {
        inputTokens: result.usage.inputTokens ?? 0,
        outputTokens: result.usage.outputTokens ?? 0,
      },
    }
  } catch (error) {
    console.error('[history-import] photo transcription failed:', error)
    return { success: false, error: 'transcribe' }
  }
}
