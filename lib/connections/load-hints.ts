import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadThemes } from '../insights/load-themes'
import { conditionOfCycle, themeOf } from '../forecasts/topics'
import { themeOfQuestion } from '../studies/insight'
import type { Item } from './model'
import type { Hints } from './hints'

/** Reads the themes and sky behind items, through the caller's RLS client. */
export async function loadHints(db: SupabaseClient, items: Item[], withJournal: boolean): Promise<Hints> {
  const hints: Hints = {}
  const [topics, studies, themes] = await Promise.all([
    items.some((i) => i.key.startsWith('take:'))
      ? db.from('forecast_moments').select('id,title,take,theme,cycle_id,period_end').order('period_start', { ascending: false }).limit(500)
      : null,
    db.from('personal_studies').select('id,condition_type,condition_key').limit(200),
    withJournal ? loadThemes(db) : null,
  ])
  for (const t of topics?.data ?? []) {
    const c = conditionOfCycle(t.cycle_id), theme = themeOf(t)
    hints['take:' + t.id] = { themes: theme ? [theme] : [], sky: c ? c.condition_type + '|' + c.condition_key : undefined, end: t.period_end }
  }
  const labels = new Map(items.map((i) => [i.key, i.label]))
  for (const s of studies.data ?? []) {
    const theme = themeOfQuestion(labels.get('moment:' + s.id) ?? '')
    hints['moment:' + s.id] = { themes: theme ? [theme] : [], sky: s.condition_type + '|' + s.condition_key }
  }
  for (const [id, t] of themes ?? []) hints['entry:' + id] = { themes: t.themes }
  return hints
}
