import 'server-only'
import { loadOwnConsent } from '@/lib/context/load-consent'
import { createServerSupabase } from '@/lib/supabase/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { localDate } from '@/lib/reflections/periods'
import { loadEdges, loadItems, loadSkies } from '@/lib/connections/load'
import { adjacent } from '@/lib/connections/model'
import { contextFor, suggestRelated, type Context } from './map-explorer'
import { loadHints } from '../connections/load-hints'
import { profileChart } from '../forecasts/day-sky'
import { nextWindow } from './pattern-explorer'
import { conditionFor } from '../studies/sky'
import type { Planet } from '@/types/blueprint'
import type { Capture } from './map-history'

export async function loadMapHistory() {
  const db = await createServerSupabase()
  const [profile, items, edges, skies, studies] = await Promise.all([
    db
      .from('user_profiles')
      .select(
        'id,natal_chart,birth_date,birth_time,birth_time_unknown,house_system,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz',
      )
      .single(),
    loadItems(),
    loadEdges(),
    loadSkies().catch(() => null),
    db.from('personal_studies').select('id,condition_type,condition_key,started,finished'),
  ])
  if (profile.error) throw Error('Planner location unavailable')
  const { timeZone } = resolvePlannerLocation(profile.data)
  const collections = items
    .filter((i) => i.key.startsWith('moment:') && i.detail === 'Constellation')
    .map((i) => ({
      key: i.key,
      name: i.label,
      topics: adjacent(edges, i.key)
        .filter((l) => l.key.startsWith('topic:'))
        .map((l) => l.key.slice(6)),
    }))
  const history: Capture[] = []
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  for (;;) {
    const { data, error } = await db
      .from('oracle_captures')
      .select('id,created_at,capture_topics!inner(kind,label)')
      .eq('include_in_insights', true)
      .order('created_at', { ascending: false })
      .order('id')
      .range(history.length, history.length + 499)
    if (error) throw Error('Map history unavailable')
    for (const row of data)
      history.push({
        id: row.id,
        day: fmt.format(new Date(row.created_at)),
        topics: row.capture_topics as Capture['topics'],
      })
    if (data.length < 500) break
  }
  const today = localDate(new Date(), timeZone)
  const context = suggestRelated(contextFor(items, edges, history), history, await loadHints(db, items, false).catch(() => ({})))
  let partial = !skies || !!studies.error
  const byKey = new Map(items.map((i) => [i.key, i]))
  for (const row of context) {
    if (row.layer !== 'Research' && row.layer !== 'Patterns') continue
    const item = byKey.get(row.key)!
    const study = studies.data?.find((s) => 'moment:' + s.id === row.key)
    const type = study?.condition_type ?? item.detail,
      key = study?.condition_key ?? item.label
    row.skyDays = [
      ...new Set(
        (skies ?? [])
          .filter(
            (s) =>
              (!study ||
                (s.entry_date >= study.started && (!study.finished || s.entry_date <= study.finished))) &&
              (type === 'lunar_phase'
                ? s.lunar_phase === key
                : type === 'lunar_sign'
                  ? s.lunar_sign === key
                  : type === 'aspect' && s.aspects.includes(key)),
          )
          .map((s) => s.entry_date),
      ),
    ]
      .sort()
      .reverse()
  }
  const consent = await loadOwnConsent(db)
  if (consent.failed) partial = true
  for (let offset = 0; consent.checkIns; offset += 500) {
    const { data, error } = await db
      .from('daily_logs')
      .select('log_date,mood_tag,energy_level,lunar_phase')
      .lte('log_date', today)
      .order('log_date')
      .range(offset, offset + 499)
    if (error) {
      partial = true
      break
    }
    for (const log of data) {
      if (!log.mood_tag && !log.energy_level) continue
      context.push({
        key: 'log:' + log.log_date,
        layer: 'Check-ins',
        title: [log.mood_tag, log.energy_level && 'Energy ' + log.energy_level + '/5']
          .filter(Boolean)
          .join(' · '),
        day: log.log_date,
        sky: log.lunar_phase ? log.lunar_phase + ' Moon' : '',
        href: '',
        via: [],
        topics: [],
        captures: [],
        suggested: [],
      } satisfies Context)
    }
    if (data.length < 500) break
  }
  const natal = profileChart(profile.data)
  const returns: Record<string, string | null> = {}
  for (const key of new Set(
    history.flatMap((c) => c.topics.filter((t) => t.kind === 'transit_aspect').map((t) => t.label)),
  )) {
    try {
      const degree = natal?.[key.split(':')[2].toLowerCase() as Lowercase<Planet>]?.longitude
      if (degree != null)
        returns[key] = nextWindow(
          today,
          conditionFor({ condition_type: 'aspect', condition_key: key, natal_degrees: degree }),
        )
    } catch {
      /* Free-form tags may have no calculable return. */
    }
  }
  return { history, collections, today, context, partial, returns, owner: profile.data.id }
}
