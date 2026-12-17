import { patternTitle } from '@/lib/insights/pattern-sky'
import { auth } from '@clerk/nextjs/server'
import { requireOracleAccess } from '@/lib/commerce/access'
import { loadItems, loadEdges } from '@/lib/connections/load'
import { adjacent, bridges, oracleOnly, type Item } from '@/lib/connections/model'
import { createServerSupabase } from '@/lib/supabase/server'
import { todayISO } from '@/lib/today/get-today-context'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { Research } from '@/components/studies/Research'
import { conditionFor } from '@/lib/studies/sky'
import { loadSuggestions } from '@/lib/studies/load-suggestions'
import { guidedIdeas, researchTab } from '@/lib/studies/guided'
import { dateSeries, validCondition, type Observation, type Study } from '@/lib/studies/model'
import { addDays } from '@/lib/reflections/periods'
import { z } from 'zod'

export const metadata = { title: 'Personal research — Kairos' }
export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string
    study?: string
    pattern?: string
    type?: string
    key?: string
    new?: string
    idea?: string
    section?: string
    advanced?: string
    explore?: string
  }>
}) {
  const db = await createServerSupabase()
  const [params, profile, result] = await Promise.all([
    searchParams,
    db
      .from('user_profiles')
      .select('birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
      .single(),
    db
      .from('personal_studies')
      .select(
        'id,condition_type,condition_key,started,finished,metric,threshold,conclusion,direction,natal_degrees,personal_moments!inner(title)',
      )
      .order('created_at', { ascending: false }),
  ])
  if (profile.error || result.error) return <DataUnavailable title="Your studies couldn’t load." />
  const today = todayISO(resolvePlannerLocation(profile.data).timeZone)
  const studies: Study[] = result.data.map((r) => ({
    id: r.id,
    title: (r.personal_moments as unknown as { title: string }).title,
    started: r.started,
    finished: r.finished,
    direction: r.direction,
    metric: r.metric,
    threshold: r.threshold,
    conclusion: r.conclusion,
    condition_key: r.condition_key,
    condition_type: r.condition_type,
  }))
  const selected = params.study ? studies.find((s) => s.id === params.study) : undefined
  const initial =
    typeof params.type === 'string' &&
    typeof params.key === 'string' &&
    validCondition(params.type, params.key)
      ? {
          type: params.type,
          key: params.key,
          pattern: z.string().uuid().safeParse(params.pattern).success ? params.pattern : undefined,
        }
      : undefined
  const tab = researchTab(params, !!initial)
  const creating = tab === 'Advanced' && (!!initial || params.new === '1' || !studies.length)
  const dashboard = !params.study && !creating
  const logs: Record<string, Observation[]> = {},
    windows: Record<string, string[]> = {}
  const journals: Record<string, { id: string; title: string }> = {}
  const energy: Record<string, number> = {}
  const related: (Item & { reason: string })[] = []
  const scope = creating ? [] : selected ? [selected] : dashboard && tab !== 'For you' ? studies : []
  const { userId } = await auth()
  const [items, edges, denied, levels, loaded] = await Promise.all([
    selected ? loadItems().catch(() => []) : [],
    selected ? loadEdges().catch(() => []) : [],
    userId ? requireOracleAccess(userId) : true,
    selected?.metric === 'energy'
      ? db
          .from('daily_logs')
          .select('log_date,energy_level')
          .gte('log_date', selected.started)
          .order('log_date', { ascending: false })
      : null,
    Promise.all(
      scope.map(async (study) => {
        if (
          !validCondition(study.condition_type, study.condition_key) ||
          !z.string().date().safeParse(study.started).success ||
          study.started < '1900-01-01' ||
          study.started > today ||
          (study.finished && study.finished > today)
        )
          return false
        const raw = result.data.find((r) => r.id === study.id)!
        const matches = conditionFor({ ...study, natal_degrees: raw.natal_degrees })
        windows[study.id] = dateSeries(
          study.started,
          study.finished ?? (dashboard ? today : addDays(today, 90)),
        ).filter(matches)
        const entries: Observation[] = []
        for (;;) {
          const { data, error } = await db
            .from('study_observations')
            .select(selected ? 'day,outcome,matched,note,value' : 'day,outcome,matched,value')
            .eq('study_id', study.id)
            .order('day', { ascending: false })
            .range(entries.length, entries.length + 499)
          if (error) return false
          entries.push(...(data as unknown as Observation[]).map((o) => ({ ...o, note: o.note ?? '' })))
          if (data.length < 500) break
        }
        logs[study.id] = entries
        return true
      }),
    ),
  ])
  if (loaded.includes(false)) return <DataUnavailable title="Your research couldn’t load." />
  const suggestions = !denied && !selected && (tab === 'For you' || tab === 'Advanced') && (!initial || initial.pattern)
    ? await loadSuggestions(today, studies, initial?.pattern).catch(() => [])
    : []
  const idea = creating ? guidedIdeas(suggestions, studies).find(
    (s) => (s.pattern ?? 'starter') + '.' + s.theme === params.idea,
  ) : undefined
  if (selected) {
    for (const r of levels?.data ?? []) if (r.energy_level != null) energy[r.log_date] = r.energy_level
    const visible = items
      .filter((i) => !denied || !oracleOnly(i.key))
      .map((i) => (i.key.startsWith('pattern:') ? { ...i, label: patternTitle(i.detail ?? '', i.label) } : i))
    const index = new Map(visible.map((i) => [i.key, i]))
    for (const item of visible)
      if (
        item.key.startsWith('entry:') &&
        item.day &&
        item.day >= selected.started &&
        item.day <= (selected.finished ?? today)
      )
        journals[item.day] = { id: item.key.slice(6), title: item.label }
    const key = 'moment:' + selected.id
    const links = edges.filter((e) => index.has(e.a) && index.has(e.b))
    for (const link of adjacent(links, key))
      related.push({ ...index.get(link.key)!, reason: 'Linked to this question' })
    for (const { item, via } of bridges(visible, links, key))
      related.push({ ...item, reason: 'Through ' + index.get(via[0])!.label })
  }
  const observations = selected ? (logs[selected.id] ?? []) : []
  const dates = selected ? (windows[selected.id] ?? []) : []
  return (
    <Research
      tab={tab}
      explore={params.explore}
      {...{
        dashboard,
        logs,
        windows,
        journals,
        energy,
        related: related.slice(0, 5),
      }}
      key={creating ? 'new' + initial?.key + params.idea : (selected?.id ?? tab)}
      suggestions={suggestions}
      idea={idea}
      studies={studies}
      selected={selected}
      today={today}
      dates={dates}
      observations={observations}
      creating={creating}
      initial={initial}
    />
  )
}
