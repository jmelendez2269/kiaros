/**
 * Pure selection rules for imported memories in Stelloquy's prompt.
 * No server-only imports, so the rules can be unit-tested directly.
 */

export interface ImportedRecallRow {
  id: string
  body: string
  category: string
  occurred_on: string | null
  created_at: string
  score: number
}

export interface RecalledImportedMemory {
  id: string
  body: string
  category: string
  occurred_on: string | null
  imported_on: string
}

/** Same floor as journal recall (lib/journal/memory-retrieval.ts). */
export const MIN_IMPORTED_RECALL_RANK = 0.05
/** Imported facts take at most this many places next to the five journal entries. */
export const MAX_IMPORTED_IN_PROMPT = 2
export const IMPORTED_RECALL_CHAR_BUDGET = 900

export function selectImportedMemoriesForPrompt(rows: ImportedRecallRow[]): RecalledImportedMemory[] {
  const sorted = [...rows].sort((a, b) => b.score - a.score)
  let remaining = IMPORTED_RECALL_CHAR_BUDGET
  const selected: RecalledImportedMemory[] = []
  for (const row of sorted) {
    if (row.score < MIN_IMPORTED_RECALL_RANK) break
    if (selected.length >= MAX_IMPORTED_IN_PROMPT) break
    if (row.body.length > remaining) continue
    remaining -= row.body.length
    selected.push({
      id: row.id,
      body: row.body,
      category: row.category,
      occurred_on: row.occurred_on,
      imported_on: row.created_at.slice(0, 10),
    })
  }
  return selected
}
