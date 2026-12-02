import { NextResponse } from 'next/server'
import { memoryImportCopy } from '@/lib/copy/memory-import'
import { extractMemoriesFromPaste } from '@/lib/memory-import/extract'
import { guardMemoryImportRoute } from '@/lib/memory-import/route-guard'
import { extractRequestSchema, MAX_PASTE_CHARS } from '@/lib/memory-import/types'

export const maxDuration = 60

/**
 * Splits pasted ChatGPT memories into facts for review. Stores nothing:
 * the pasted text and the proposed facts only live in this response.
 */
export async function POST(req: Request) {
  try {
    const guard = await guardMemoryImportRoute()
    if (!guard.ok) return guard.response

    const raw = (await req.json().catch(() => null)) as { text?: unknown } | null
    if (typeof raw?.text === 'string' && raw.text.trim().length > MAX_PASTE_CHARS) {
      return NextResponse.json({ error: memoryImportCopy.errors.tooLong }, { status: 413 })
    }
    const parsed = extractRequestSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: memoryImportCopy.errors.invalidRequest }, { status: 400 })
    }

    const result = await extractMemoriesFromPaste({ userProfileId: guard.profileId, text: parsed.data.text })
    if (!result.success) return NextResponse.json({ error: result.error }, { status: 422 })
    return NextResponse.json({ items: result.data })
  } catch (error) {
    console.error('[memory-import/extract] POST failed:', error)
    return NextResponse.json({ error: memoryImportCopy.errors.couldNotSave }, { status: 500 })
  }
}
