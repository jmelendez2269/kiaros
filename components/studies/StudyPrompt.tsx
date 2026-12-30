import { createServerSupabase } from '@/lib/supabase/server'
import { QuickQuestion } from './QuickQuestion'
import { loadStudies, logStudyError } from '@/lib/studies/load-studies'

export function StudyPrompt({ today }: { today: string }) {
  return studyPromptForDay(today)
}

export async function studyPromptForDay(today: string, journal = false) {
  const db = await createServerSupabase()
  const [studies, logs] = await Promise.all([
    loadStudies(db, { columns: 'id,metric,mode', activeOn: today, oldestFirst: true }),
    db.from('study_observations').select('study_id').eq('day', today),
  ])
  if (logs.error) logStudyError('observations lookup', logs.error)
  if (studies.error || logs.error) return null
  const recorded = new Set(logs.data.map((r) => r.study_id))
  const open = studies.studies.filter((s) => !recorded.has(s.id))
  if (!open.length) return null
  const study = open.find((s) => s.metric === 'binary') ?? open[0]
  return (
    <QuickQuestion
      key={today + study.id}
      id={study.id}
      title={study.title}
      today={today}
      binary={study.metric === 'binary' && study.mode !== 'reflect'}
      reflect={study.mode === 'reflect'}
      count={open.length}
      journal={journal}
    />
  )
}
