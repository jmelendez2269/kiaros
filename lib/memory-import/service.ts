import 'server-only'
import { z } from 'zod'
import { createAdminSupabase } from '@/lib/supabase/admin'
import {
  importedMemoryRowSchema,
  type ImportedMemory,
  type MemoryImportResult,
  type SaveRequest,
} from './types'

const MEMORY_COLUMNS = 'id, body, category, sensitive, include_in_stelloquy, occurred_on, created_at'

/** Every write is scoped by user_id here, because the service-role client bypasses RLS. */

export async function listImportedMemories(
  userProfileId: string,
): Promise<MemoryImportResult<ImportedMemory[]>> {
  const { data, error } = await createAdminSupabase()
    .from('imported_memories')
    .select(MEMORY_COLUMNS)
    .eq('user_id', userProfileId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
  if (error) return { success: false, error: "We couldn't load your imported memories." }
  const parsed = z.array(importedMemoryRowSchema).safeParse(data ?? [])
  if (!parsed.success) return { success: false, error: "We couldn't load your imported memories." }
  return { success: true, data: parsed.data }
}

export async function saveImportedMemories(
  userProfileId: string,
  request: SaveRequest,
): Promise<MemoryImportResult<{ importId: string; saved: number }>> {
  const admin = createAdminSupabase()
  const { data: importRow, error: importError } = await admin
    .from('memory_imports')
    .insert({ user_id: userProfileId, source: 'chatgpt_paste', item_count: request.items.length })
    .select('id')
    .single()
  if (importError || !importRow) {
    return { success: false, error: "We couldn't save your memories. Please try again." }
  }

  const rows = request.items.map((item) => ({
    user_id: userProfileId,
    import_id: importRow.id as string,
    body: item.body,
    category: item.category,
    sensitive: item.sensitive,
    include_in_stelloquy: item.include_in_stelloquy,
  }))
  const { error: rowsError } = await admin.from('imported_memories').insert(rows)
  if (rowsError) {
    // Don't leave an empty import behind.
    await admin.from('memory_imports').delete().eq('id', importRow.id).eq('user_id', userProfileId)
    return { success: false, error: "We couldn't save your memories. Please try again." }
  }
  return { success: true, data: { importId: importRow.id as string, saved: rows.length } }
}

export async function updateImportedMemory(
  userProfileId: string,
  memoryId: string,
  patch: { body?: string; include_in_stelloquy?: boolean },
): Promise<MemoryImportResult<ImportedMemory>> {
  const { data, error } = await createAdminSupabase()
    .from('imported_memories')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', memoryId)
    .eq('user_id', userProfileId)
    .select(MEMORY_COLUMNS)
    .maybeSingle()
  if (error) return { success: false, error: "We couldn't save that change." }
  if (!data) return { success: false, error: 'That memory was not found.' }
  const parsed = importedMemoryRowSchema.safeParse(data)
  if (!parsed.success) return { success: false, error: "We couldn't save that change." }
  return { success: true, data: parsed.data }
}

export async function deleteImportedMemory(
  userProfileId: string,
  memoryId: string,
): Promise<MemoryImportResult<null>> {
  const { error } = await createAdminSupabase()
    .from('imported_memories')
    .delete()
    .eq('id', memoryId)
    .eq('user_id', userProfileId)
  if (error) return { success: false, error: "We couldn't delete that memory." }
  return { success: true, data: null }
}

/** Deleting the imports cascades to every imported memory. */
export async function deleteAllImportedMemories(
  userProfileId: string,
): Promise<MemoryImportResult<null>> {
  const { error } = await createAdminSupabase()
    .from('memory_imports')
    .delete()
    .eq('user_id', userProfileId)
  if (error) return { success: false, error: "We couldn't delete your imported memories." }
  return { success: true, data: null }
}
