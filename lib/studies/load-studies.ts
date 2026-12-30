import type { SupabaseClient } from '@supabase/supabase-js'
import type { Study } from './model'

export type StudyRow = Study & { natal_degrees: number | null }
export type LoadError = { code?: string; message: string }

const COLUMNS = 'id,condition_type,condition_key,started,finished,metric,threshold,conclusion,direction,natal_degrees,mode,shared'

/** Logs which read failed. Only the code and message: never a member's words. */
export function logStudyError(where: string, error: LoadError) {
  console.error(`[studies] ${where} failed`, { code: error.code, message: error.message })
}

/**
 * Reads the member's studies and their titles in two plain queries, so the
 * page does not depend on PostgREST discovering the composite foreign key.
 * Pass the caller's RLS client.
 */
export async function loadStudies(
  db: SupabaseClient,
  options: { columns?: string; activeOn?: string; oldestFirst?: boolean; limit?: number; userId?: string } = {},
): Promise<{ studies: StudyRow[]; error: LoadError | null }> {
  let query = db.from('personal_studies').select(options.columns ?? COLUMNS)
  if (options.userId) query = query.eq('user_id', options.userId)
  if (options.activeOn) query = query.is('finished', null).lte('started', options.activeOn)
  let ordered = query.order('created_at', { ascending: !!options.oldestFirst })
  if (options.limit) ordered = ordered.limit(options.limit)
  const { data, error } = await ordered
  if (error) {
    logStudyError('load studies', error)
    return { studies: [], error }
  }
  const rows = (data ?? []) as unknown as Omit<StudyRow, 'title'>[]
  if (!rows.length) return { studies: [], error: null }

  const titles = new Map<string, string>()
  for (let i = 0; i < rows.length; i += 100) {
    const moments = await db
      .from('personal_moments')
      .select('id,title')
      .in('id', rows.slice(i, i + 100).map((r) => r.id))
    if (moments.error) {
      logStudyError('load study titles', moments.error)
      return { studies: [], error: moments.error }
    }
    for (const m of moments.data ?? []) titles.set(m.id, m.title)
  }
  return {
    studies: rows.flatMap((r) => {
      const title = titles.get(r.id)
      return title === undefined ? [] : [{ ...r, title }]
    }),
    error: null,
  }
}
