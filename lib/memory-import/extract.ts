import 'server-only'
import { generateText, Output } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { z } from 'zod'
import {
  buildMemoryImportSystemPrompt,
  buildMemoryImportUserPrompt,
} from '@/lib/ai/memory-import-system-prompt'
import { getMonthlyUsage, recordUsage } from '@/lib/ai/usage'
import {
  dedupeExtractedMemories,
  MEMORY_CATEGORIES,
  MONTHLY_EXTRACTION_LIMIT,
  type ExtractedMemory,
  type MemoryImportResult,
} from './types'

export const MEMORY_IMPORT_MODEL_ID = 'claude-haiku-4-5'
const MAX_OUTPUT_TOKENS = 8000

// Deliberately loose: an over-long fact should be trimmed later, not fail the whole call.
const modelOutputSchema = z.object({
  items: z.array(
    z.object({
      body: z.string(),
      category: z.enum(MEMORY_CATEGORIES),
      sensitive: z.boolean(),
    }),
  ),
})

export async function extractMemoriesFromPaste(params: {
  userProfileId: string
  text: string
}): Promise<MemoryImportResult<ExtractedMemory[]>> {
  const usage = await getMonthlyUsage(params.userProfileId, 'memory_import')
  if (usage.messageCount >= MONTHLY_EXTRACTION_LIMIT) {
    return {
      success: false,
      error: `You've reached this month's limit of ${MONTHLY_EXTRACTION_LIMIT} imports. It resets on the first of next month.`,
    }
  }

  try {
    const result = await generateText({
      model: anthropic(MEMORY_IMPORT_MODEL_ID),
      output: Output.object({ schema: modelOutputSchema }),
      system: buildMemoryImportSystemPrompt(),
      prompt: buildMemoryImportUserPrompt(params.text),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    })

    await recordUsage({
      userId: params.userProfileId,
      feature: 'memory_import',
      model: MEMORY_IMPORT_MODEL_ID,
      messages: 1,
      inputTokens: result.usage.inputTokens ?? 0,
      outputTokens: result.usage.outputTokens ?? 0,
    }).catch((err) => console.error('[memory-import] usage record failed:', err))

    return { success: true, data: dedupeExtractedMemories(result.output.items) }
  } catch (err) {
    console.error('[memory-import] extraction failed:', err)
    return {
      success: false,
      error: "We couldn't read that text just now. Please try again in a moment.",
    }
  }
}
