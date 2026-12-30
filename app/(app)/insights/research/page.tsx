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
import { loadChart, loadContext, loadPastEntries, loadStarters, loadSuggestions } from '@/lib/studies/load-suggestions'
import { themeOfQuestion } from '@/lib/studies/insight'
import { loadStudies, logStudyError } from '@/lib/studies/load-studies'
import { guidedIdeas, ideaKey, researchTab } from '@/lib/studies/guided'
import { dateSeries, validCondition, type Observation, type Study } from '@/lib/studies/model'
import { addDays } from '@/lib/reflections/periods'
import { z } from 'zod'
import { CatchUpThemes } from '@/components/insights/CatchUpThemes'
import { readable } from '@/lib/ai/journal-theme-extractor'
import { isSlow } from '@/lib/studies/insight'
import { loadTopic } from '@/lib/forecasts/load-topics'
import { studyConditionFor } from '@/lib/forecasts/topics'
import { questions } from '@/lib/studies/suggestions'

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
    forecast?: string
  }>
}) {
  const [db, { userId }] = await Promise.all([createServerSupabase(), auth()])
  const [params, profile, result] = await Promise.all([
    searchParams,
    db
      .from('user_profiles')
      .select('id,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
      .eq('clerk_user_id', userId ?? '')
      .maybeSingle(),
    loadStudies(db),
  ])
  if (!profile.data)
    logStudyError('profile lookup', profile.error ?? { code: 'no_profile', message: 'No profile visible to this session' })
  if (!profile.data || result.error) return <DataUnavailable title="Your studies couldn’t load." />
  const today = todayISO(resolvePlannerLocation(profile.data).timeZone)
  let studies: Study[] = result.studies.map((r) => ({
    id: r.id,
    title: r.title,
    started: r.started,
    finished: r.finished,
    direction: r.direction,
    metric: r.metric,
    threshold: r.threshold,
    conclusion: r.conclusion,
    condition_key: r.condition_key,
    condition_type: r.condition_type,
    mode: r.mode,
    shared: r.shared,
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
  const scope = creating ? [] : selected ? [selected] : !dashboard ? [] : tab === 'For you' ? studies.filter((s) => !s.finished) : studies
  const skipped = new Set<string>()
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
        try {
          if (
            !validCondition(study.condition_type, study.condition_key) ||
            !z.string().date().safeParse(study.started).success ||
            study.started < '1900-01-01' ||
            study.started > today ||
            (study.finished && study.finished > today)
          )
            throw Error('Invalid study condition or dates')
          const raw = result.studies.find((r) => r.id === study.id)!
          const matches = conditionFor({ ...study, natal_degrees: raw.natal_degrees })
          windows[study.id] = dateSeries(
            study.started,
            study.finished ?? (dashboard ? today : addDays(today, 90)),
          ).filter(matches)
        } catch (e) {
          // One unreadable question is set aside; the others still load.
          logStudyError('sky calculation for ' + study.id, { message: e instanceof Error ? e.message : 'unknown' })
          skipped.add(study.id)
          return !selected
        }
        const entries: Observation[] = []
        for (;;) {
          const { data, error } = await db
            .from('study_observations')
            .select(selected || study.mode === 'reflect' ? 'day,outcome,matched,note,value' : 'day,outcome,matched,value')
            .eq('study_id', study.id)
            .order('day', { ascending: false })
            .range(entries.length, entries.length + 499)
          if (error) {
            logStudyError('observations lookup', error)
            return false
          }
          entries.push(...(data as unknown as Observation[]).map((o) => ({ ...o, note: o.note ?? '' })))
          if (data.length < 500) break
        }
        logs[study.id] = entries
        return true
      }),
    ),
  ])
  if (loaded.includes(false)) return <DataUnavailable title="Your research couldn’t load." />
  if (skipped.size) studies = studies.filter((s) => !skipped.has(s.id))
  const suggesting = !selected && (tab === 'For you' || tab === 'Advanced') && (!initial || !!initial.pattern)
  const following = dashboard && tab === 'Following'
  const [chart, entries] = await Promise.all([
    suggesting || following ? loadChart(userId ?? '').catch(() => null) : null,
    !denied && (suggesting || following) ? loadPastEntries(today).catch(() => []) : [],
  ])
  const [suggestions, starters] = await Promise.all([
    !denied && suggesting ? loadSuggestions(today, studies, initial?.pattern, { entries, chart }).catch(() => []) : [],
    suggesting ? loadStarters(chart).catch(() => []) : [],
  ])
  const ideas = guidedIdeas(suggestions, studies, starters)
  const idea = creating ? ideas.find((s) => ideaKey(s) === params.idea) : undefined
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
  const topicId = tab === 'For you' ? z.string().uuid().safeParse(params.forecast).data : undefined
  const topic = topicId ? await loadTopic(profile.data.id, topicId) : null
  const theme = topic?.theme ?? 'Emotions'
  const fromForecast = topic
    ? { ...studyConditionFor(topic.cycle_id, topic.theme), theme, question: questions[theme], examples: [], count: 0, total: 0, forecast: topic }
    : undefined
  const context = await loadContext(today, following
    ? studies.filter((s) => !s.finished).map((s) => ({ ...s, theme: themeOfQuestion(s.title), before: s.started, ahead: true, natal: result.studies.find((r) => r.id === s.id)?.natal_degrees }))
    : tab === 'For you'
      ? (fromForecast ? [fromForecast] : ideas).map((i) => ({ ...i, id: ideaKey(i), before: addDays(today, 1), ahead: true }))
      : [], entries, chart, !denied)
  const observations = selected ? (logs[selected.id] ?? []) : []
  const dates = selected ? (windows[selected.id] ?? []) : []
  const research = (
    <Research
      tab={tab}
      explore={params.forecast && !topic ? 'forecast' : params.explore}
      extras={{ canShare: !denied, fromForecast, starters, ...context }}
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
  const catchUp = tab === 'For you' && !denied && !params.explore && !topic &&
    (entries.some((e) => !e.saved && readable(e)) || suggestions.some((s) => !s.worded && !isSlow(s)))
  return (
    <>
      {catchUp && <CatchUpThemes wording />}
      {skipped.size > 0 &&
      <p role="status" className="mx-auto max-w-5xl px-3 pt-5 text-sm text-bone-muted sm:px-6">
        {skipped.size === 1 ? 'One question is hidden for now' : `${skipped.size} questions are hidden for now`} because
        Kairos couldn’t calculate the sky for {skipped.size === 1 ? 'it' : 'them'}. Your answers are still saved.
      </p>}
      {research}
    </>
  )
}
