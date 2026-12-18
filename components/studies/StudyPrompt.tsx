import { createServerSupabase } from '@/lib/supabase/server'
import { QuickQuestion } from './QuickQuestion'

export function StudyPrompt({ today }: { today: string }) {
  return studyPromptForDay(today)
}

export async function studyPromptForDay(today: string, journal = false) {
  const db = await createServerSupabase()
  const [studies, logs] = await Promise.all([
    db
      .from('personal_studies')
      .select('id, metric, personal_moments!inner(title)')
      .is('finished', null)
      .lte('started', today)
      .order('created_at'),
    db.from('study_observations').select('study_id').eq('day', today),
  ])
  if (studies.error || logs.error) return null
  const recorded = new Set(logs.data.map((r) => r.study_id))
  const open = studies.data.filter((s) => !recorded.has(s.id))
  if (!open.length) return null
  const study = open.find((s) => s.metric === 'binary') ?? open[0]
  return (
    <QuickQuestion
      key={today + study.id}
      id={study.id}
      title={(study.personal_moments as unknown as { title: string }).title}
      today={today}
      binary={study.metric === 'binary'}
      count={open.length}
      journal={journal}
    />
  )
}
