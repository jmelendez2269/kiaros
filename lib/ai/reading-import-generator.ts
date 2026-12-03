import 'server-only'

import { anthropic } from '@ai-sdk/anthropic'
import { generateText, Output, type UserContent } from 'ai'
import { readingDraftSchema, type ReadingDraft, type ReadingPhotoType, type ReadingSource } from '@/lib/journal/reading-import'
import { buildReadingImportSystemPrompt, buildReadingImportUserPrompt } from './reading-import-system-prompt'

export const READING_IMPORT_MODEL = 'claude-haiku-4-5'

export type ReadingDraftResult =
  | {
      success: true
      data: ReadingDraft
      usage: { inputTokens: number; outputTokens: number }
    }
  | { success: false; error: string }

/**
 * Reads a pasted conversation and an optional photo of a spread, and returns
 * a draft entry. Nothing is saved here.
 */
export async function draftReadingEntry(params: {
  source: ReadingSource
  transcript: string
  context: string
  photo: { data: Uint8Array; mediaType: ReadingPhotoType } | null
}): Promise<ReadingDraftResult> {
  const content: UserContent = [
    {
      type: 'text',
      text: buildReadingImportUserPrompt({
        transcript: params.transcript,
        context: params.context,
        hasPhoto: Boolean(params.photo),
      }),
    },
  ]
  if (params.photo) {
    content.push({ type: 'image', image: params.photo.data, mediaType: params.photo.mediaType })
  }

  try {
    const result = await generateText({
      model: anthropic(READING_IMPORT_MODEL),
      output: Output.object({ schema: readingDraftSchema }),
      system: buildReadingImportSystemPrompt(params.source),
      messages: [{ role: 'user', content }],
      maxOutputTokens: 2500,
      temperature: 0.2,
      abortSignal: AbortSignal.timeout(55_000),
    })
    return {
      success: true,
      data: result.output,
      usage: {
        inputTokens: result.usage.inputTokens ?? 0,
        outputTokens: result.usage.outputTokens ?? 0,
      },
    }
  } catch (error) {
    console.error('[reading-import] draft failed:', error)
    return {
      success: false,
      error: 'The reading could not be read just now. Please try again in a moment.',
    }
  }
}
