import 'server-only'
import { generateText, Output } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { z } from 'zod'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { checkThemes, checkWordings } from '@/lib/insights/shared-themes'
import { loadThemes } from '@/lib/insights/load-themes'
import type { Suggestion, Entry } from '@/lib/studies/suggestions'
import { getMonthlyUsage, JOURNAL_THEMES_MONTHLY_LIMIT, recordUsage, STUDY_WORDING_MONTHLY_LIMIT } from './usage'
import { assembleJournalThemesPrompt, assembleStudyWordingPrompt, JOURNAL_THEMES_SYSTEM_PROMPT, STUDY_WORDING_SYSTEM_PROMPT } from './journal-themes-system-prompt'

const MODEL_ID = 'claude-haiku-4-5'
export const THEME_BATCH = 12
export const readable = (e: { body: string | null }) => (e.body ?? '').trim().length >= 40

const themeSchema = z.object({ entries: z.array(z.object({ id: z.string(), title: z.string(), themes: z.array(z.string()) })) })
const wordingSchema = z.object({
  wordings: z.array(z.object({ idea: z.number().int(), condition_type: z.string(), condition_key: z.string(), question: z.string(), entry_ids: z.array(z.string()) })),
})
const failed = (what: string, err: unknown) => console.error(`[themes] ${what} failed`, err instanceof Error ? err.name + ': ' + err.message.slice(0, 120) : '')

/**
 * Reads the newest included entries that have no saved themes yet. The
 * database refuses the write if consent was withdrawn meanwhile.
 */
export async function readJournalThemes(userId: string): Promise<number> {
  try {
    if ((await getMonthlyUsage(userId, 'journal_themes')).messageCount >= JOURNAL_THEMES_MONTHLY_LIMIT) return 0
    const admin = createAdminSupabase()
    const [done, { data, error }] = await Promise.all([
      loadThemes(admin, userId),
      admin.from('journal_entries').select('id,title,body').eq('user_id', userId).eq('include_in_insights', true)
        .order('entry_date', { ascending: false }).limit(400),
    ])
    if (error) throw Error(error.message)
    const batch = (data ?? []).filter((e) => !done.has(e.id) && readable(e)).slice(0, THEME_BATCH)
    if (!batch.length) return 0
    const result = await generateText({
      model: anthropic(MODEL_ID), output: Output.object({ schema: themeSchema }),
      system: JOURNAL_THEMES_SYSTEM_PROMPT, prompt: assembleJournalThemesPrompt(batch),
      maxOutputTokens: 1500, maxRetries: 1, abortSignal: AbortSignal.timeout(40_000),
    })
    await recordUsage({ userId, feature: 'journal_themes', model: MODEL_ID, messages: 1, inputTokens: result.usage.inputTokens ?? 0, outputTokens: result.usage.outputTokens ?? 0 })
    const rows = checkThemes(result.output?.entries ?? [], batch)
    // Drop anything edited while it was being read.
    const now = await admin.from('journal_entries').select('id,title,body').eq('user_id', userId).eq('include_in_insights', true).in('id', batch.map((e) => e.id))
    const same = new Set((now.data ?? []).filter((n) => batch.some((b) => b.id === n.id && b.body === n.body && b.title === n.title)).map((n) => n.id))
    const keep = rows.filter((r) => same.has(r.entry_id)).map((r) => ({ ...r, user_id: userId }))
    if (!keep.length) return 0
    const saved = await admin.from('journal_entry_themes').upsert(keep, { onConflict: 'entry_id', ignoreDuplicates: true })
    if (saved.error) throw Error(saved.error.message)
    return keep.length
  } catch (err) {
    failed('reading', err)
    return 0
  }
}

export async function wordStudies(userId: string, ideas: Suggestion[], entries: Entry[]): Promise<number> {
  const open = ideas.filter((i) => !i.worded && i.examples.length)
  if (!open.length) return 0
  try {
    if ((await getMonthlyUsage(userId, 'study_wording')).messageCount >= STUDY_WORDING_MONTHLY_LIMIT) return 0
    const text = new Map(entries.map((e) => [e.id, [e.title, e.body].filter(Boolean).join('\n')]))
    const result = await generateText({
      model: anthropic(MODEL_ID), output: Output.object({ schema: wordingSchema }),
      system: STUDY_WORDING_SYSTEM_PROMPT,
      prompt: assembleStudyWordingPrompt(open.map((i) => ({
        condition_type: i.condition_type, condition_key: i.condition_key, theme: i.theme, question: i.question,
        entries: i.examples.map((e) => ({ id: e.id, text: text.get(e.id) ?? '' })),
      }))),
      maxOutputTokens: 900, maxRetries: 1, abortSignal: AbortSignal.timeout(30_000),
    })
    await recordUsage({ userId, feature: 'study_wording', model: MODEL_ID, messages: 1, inputTokens: result.usage.inputTokens ?? 0, outputTokens: result.usage.outputTokens ?? 0 })
    const rows = checkWordings(result.output?.wordings ?? [], open).map((w) => ({ ...w, user_id: userId }))
    if (!rows.length) return 0
    const { error } = await createAdminSupabase().from('study_wordings').upsert(rows, { onConflict: 'user_id,condition_type,condition_key,theme' })
    if (error) throw Error(error.message)
    return rows.length
  } catch (err) {
    failed('wording', err)
    return 0
  }
}
