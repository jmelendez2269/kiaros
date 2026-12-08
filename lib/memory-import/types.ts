/**
 * Shared shapes for the ChatGPT memory import (paste-in).
 * Safe to import from client components: no server-only code here.
 */
import { z } from 'zod'

export const MEMORY_CATEGORIES = [
  'identity',
  'relationships',
  'work',
  'health',
  'goals',
  'preferences',
  'spiritual',
  'other',
] as const

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number]

/** Most text we accept in one paste. A long ChatGPT memory list is ~5–10k characters. */
export const MAX_PASTE_CHARS = 20_000
/** Most facts saved in one import. */
export const MAX_ITEMS_PER_IMPORT = 150
/** Longest single fact, matching the database check. */
export const MAX_MEMORY_CHARS = 600
/** Extractions allowed per member per calendar month (each one is an AI call). */
export const MONTHLY_EXTRACTION_LIMIT = 10

export const memoryBodySchema = z.string().trim().min(1).max(MAX_MEMORY_CHARS)

/** One fact as the extractor proposes it. Nothing is stored at this stage. */
export const extractedMemorySchema = z.object({
  body: memoryBodySchema,
  category: z.enum(MEMORY_CATEGORIES),
  sensitive: z.boolean(),
})

export type ExtractedMemory = z.infer<typeof extractedMemorySchema>

export const extractRequestSchema = z.object({
  text: z.string().trim().min(1).max(MAX_PASTE_CHARS),
})

/** What the review screen sends back: only the facts the member kept. */
export const saveRequestSchema = z.object({
  items: z
    .array(
      z.object({
        body: memoryBodySchema,
        category: z.enum(MEMORY_CATEGORIES),
        sensitive: z.boolean(),
        include_in_stelloquy: z.boolean(),
      }),
    )
    .min(1)
    .max(MAX_ITEMS_PER_IMPORT),
})

export type SaveRequest = z.infer<typeof saveRequestSchema>

export const updateRequestSchema = z
  .object({
    body: memoryBodySchema.optional(),
    include_in_stelloquy: z.boolean().optional(),
  })
  .refine((v) => v.body !== undefined || v.include_in_stelloquy !== undefined, {
    message: 'Nothing to update',
  })

export const importedMemoryRowSchema = z.object({
  id: z.string().uuid(),
  body: z.string(),
  category: z.enum(MEMORY_CATEGORIES),
  sensitive: z.boolean(),
  include_in_stelloquy: z.boolean(),
  occurred_on: z.string().nullable(),
  created_at: z.string(),
})

export type ImportedMemory = z.infer<typeof importedMemoryRowSchema>

export type MemoryImportResult<T> = { success: true; data: T } | { success: false; error: string }

/**
 * Normalises the extractor's output: trims, drops empties and exact
 * duplicates (case-insensitive), and caps the count.
 */
export function dedupeExtractedMemories(items: ExtractedMemory[]): ExtractedMemory[] {
  const seen = new Set<string>()
  const out: ExtractedMemory[] = []
  for (const item of items) {
    const body = item.body.trim().replace(/\s+/g, ' ')
    if (!body) continue
    const key = body.toLowerCase().replace(/[.!\s]+$/, '')
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ...item, body: body.slice(0, MAX_MEMORY_CHARS) })
    if (out.length >= MAX_ITEMS_PER_IMPORT) break
  }
  return out
}
