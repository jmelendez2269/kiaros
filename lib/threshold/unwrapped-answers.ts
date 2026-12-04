import 'server-only'

import { z } from 'zod'

import { createAdminSupabase } from '@/lib/supabase/admin'
import type { TransitResonance, UnwrappedAnswers } from '@/lib/reflections/wrapped'

type Admin = ReturnType<typeof createAdminSupabase>
type ApiResponse<T> = { success: true; data: T } | { success: false; error: string }

const TABLE = 'year_unwrapped_answers'
const MONTH = /^\d{4}-\d{2}$/

interface AnswersRow {
  best_month: string | null
  hardest_month: string | null
  words: string[] | null
  transit_id: string | null
  transit_title: string | null
  transit_resonance: TransitResonance | null
}

function fromRow(row: AnswersRow): UnwrappedAnswers {
  return {
    bestMonth: row.best_month,
    hardestMonth: row.hardest_month,
    words: row.words ?? [],
    transitId: row.transit_id,
    transitTitle: row.transit_title,
    resonance: row.transit_resonance,
  }
}

/** The member's answers for a year, or null when there are none or they can't be read. */
export async function loadUnwrappedAnswers(admin: Admin, profileId: string, year: number): Promise<UnwrappedAnswers | null> {
  const { data, error } = await admin
    .from(TABLE)
    .select('best_month, hardest_month, words, transit_id, transit_title, transit_resonance')
    .eq('user_id', profileId)
    .eq('year', year)
    .maybeSingle()
  if (error) {
    console.error('[unwrapped] answers unavailable', { code: error.code })
    return null
  }
  return data ? fromRow(data as AnswersRow) : null
}

/** One word: letters, spaces, apostrophes and hyphens, up to 24 characters. */
const word = z.string().trim().min(1).max(24).regex(/^[\p{L}\p{M}' -]+$/u)

export const answersPatchSchema = z
  .object({
    year: z.number().int().min(2000).max(2100),
    bestMonth: z.string().regex(MONTH).nullable().optional(),
    hardestMonth: z.string().regex(MONTH).nullable().optional(),
    words: z.array(word).max(3).optional(),
    transit: z
      .object({ id: z.string().min(1).max(200), title: z.string().min(1).max(200), resonance: z.enum(['yes', 'not_really', 'not_sure']) })
      .nullable()
      .optional(),
  })
  .refine(p => [p.bestMonth, p.hardestMonth].every(m => !m || m.startsWith(`${p.year}-`)), { message: 'Months must be in the year being unwrapped' })

export type AnswersPatch = z.infer<typeof answersPatchSchema>

/** Saves only the answers in the patch; the rest stay as they were. */
export async function saveUnwrappedAnswers(admin: Admin, profileId: string, patch: AnswersPatch): Promise<ApiResponse<UnwrappedAnswers>> {
  const row: Record<string, unknown> = { user_id: profileId, year: patch.year }
  if (patch.bestMonth !== undefined) row.best_month = patch.bestMonth
  if (patch.hardestMonth !== undefined) row.hardest_month = patch.hardestMonth
  if (patch.words !== undefined) row.words = [...new Set(patch.words.map(w => w.trim()))]
  if (patch.transit !== undefined) {
    row.transit_id = patch.transit?.id ?? null
    row.transit_title = patch.transit?.title ?? null
    row.transit_resonance = patch.transit?.resonance ?? null
  }
  const { data, error } = await admin
    .from(TABLE)
    .upsert(row, { onConflict: 'user_id,year' })
    .select('best_month, hardest_month, words, transit_id, transit_title, transit_resonance')
    .single()
  if (error || !data) {
    console.error('[unwrapped] answers not saved', { code: error?.code })
    return { success: false, error: "Your answer couldn't be saved just now." }
  }
  return { success: true, data: fromRow(data as AnswersRow) }
}
