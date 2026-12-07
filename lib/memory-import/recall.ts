import 'server-only'
import { z } from 'zod'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { buildRecallQuery } from '@/lib/journal/recall-query'
import { selectImportedMemoriesForPrompt, type RecalledImportedMemory } from './recall-selection'

const rowSchema = z.object({
  id: z.string().uuid(),
  body: z.string(),
  category: z.string(),
  occurred_on: z.string().nullable(),
  created_at: z.string(),
  score: z.number(),
})

/**
 * Finds imported ChatGPT memories relevant to the member's question.
 * Only facts with include_in_stelloquy = true are eligible, checked twice:
 * in the RPC, and again here right before anything reaches the prompt.
 */
export async function recallImportedMemories(
  userProfileId: string,
  question: string,
): Promise<RecalledImportedMemory[]> {
  const query = buildRecallQuery(question)
  if (!query) return []

  const admin = createAdminSupabase()
  const { data, error } = await admin.rpc('recall_imported_memories', {
    p_user_id: userProfileId,
    p_query: query,
  })
  if (error) throw new Error('Imported memory retrieval is temporarily unavailable')

  const selected = selectImportedMemoriesForPrompt(z.array(rowSchema).parse(data ?? []))
  if (selected.length === 0) return []

  const eligible = await admin
    .from('imported_memories')
    .select('id')
    .eq('user_id', userProfileId)
    .eq('include_in_stelloquy', true)
    .in('id', selected.map((m) => m.id))
  if (eligible.error) throw new Error('Imported memory consent could not be verified')
  const allowed = new Set((eligible.data ?? []).map((row) => row.id as string))
  return selected.filter((m) => allowed.has(m.id))
}
