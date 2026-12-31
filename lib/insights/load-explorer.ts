import 'server-only'
import { loadOwnConsent } from '@/lib/context/load-consent'
import { createServerSupabase } from '@/lib/supabase/server'
import { loadSkies } from '@/lib/connections/load'
import { profileChart } from '@/lib/forecasts/day-sky'
import { conditionFor } from '@/lib/studies/sky'
import { validCondition } from '@/lib/studies/model'
import { todayISO } from '@/lib/today/get-today-context'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import type { Planet } from '@/types/blueprint'
import type { PatternRow } from '@/components/insights/PatternInsights'
import { classify, nextWindow, type PatternCard, type RecordCard } from './pattern-explorer'
import { patternTitle, type PatternKind } from './pattern-sky'
import { loadPatternSkyDays } from './load-pattern-sky'
import { memoryTitles } from './memory-titles'
import { loadThemes } from './load-themes'
import { themesFor, topicsForSky } from './shared-themes'
import { loadTopics } from '../forecasts/load-topics'
import { readable } from '../ai/journal-theme-extractor'

async function pages<T>(fetchPage: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = []
  for (;;) {
    const result = await fetchPage(rows.length)
    if (result.error || !result.data) return null
    rows.push(...result.data)
    if (result.data.length < 500) return rows
  }
}
export async function loadExplorer(patterns: PatternRow[]) {
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select(
      'id,natal_chart,birth_date,birth_time,birth_time_unknown,house_system,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz',
    )
    .single()
  if (!profile) return null
  const { timeZone } = resolvePlannerLocation(profile)
  const today = todayISO(timeZone)
  const date = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const year = Number(today.slice(0, 4))
  const consent = await loadOwnConsent(db)
  const [entries, captures, logs, skies, days] = await Promise.all([
    pages((n) =>
      db
        .from('journal_entries')
        .select('id,entry_date,title,body,mood_tag,lunar_phase,lunar_sign')
        .eq('include_in_insights', true)
        .lte('entry_date', today)
        .order('id')
        .range(n, n + 499),
    ),
    pages((n) =>
      db
        .from('oracle_captures')
        .select('id,captured_text,created_at')
        .eq('include_in_insights', true)
        .order('id')
        .range(n, n + 499),
    ),
    !consent.checkIns ? [] : pages((n) =>
      db
        .from('daily_logs')
        .select('log_date,energy_level,mood_tag,lunar_phase')
        .lte('log_date', today)
        .order('log_date')
        .range(n, n + 499),
    ),
    loadSkies().catch(() => null),
    loadPatternSkyDays(db, profile.id, year, patterns).catch(() => ({}) as Record<string, string[]>),
  ])
  const [saved, skyTopics] = await Promise.all([loadThemes(db), loadTopics(profile.id, `${year - 1}-01-01`, `${year + 1}-12-31`, 500)])
  const chart = profileChart(profile)
  const skyById = new Map(skies?.map((s) => [s.id, s]))
  const checks = new Map(logs?.map((l) => [l.log_date, l]))
  const records: RecordCard[] = []
  const cards: PatternCard[] = patterns.map((p) => {
    const key = p.pattern_key,
      type = p.pattern_type
    let next: string | null = null,
      active = false
    try {
      if (validCondition(type, key)) {
        const natal =
          type === 'aspect' ? chart?.[key.split(':')[2].toLowerCase() as Lowercase<Planet>]?.longitude : null
        const match = conditionFor({
          condition_type: type as PatternKind,
          condition_key: key,
          natal_degrees: natal,
        })
        const present = new Set(days[p.id])
        const matches = (day: string) =>
          days[p.id] && day.startsWith(String(year)) ? present.has(day) : match(day)
        active = matches(today)
        next = nextWindow(today, matches)
      }
    } catch {
      /* Missing birth data can prevent a transit estimate. */
    }
    return {
      id: p.id,
      key,
      type,
      next,
      active,
      count: 0,
      reading: p.ai_summary || p.summary || '',
      voice: p.ai_summary_voice_label,
      pending: !!p.ai_synthesizing_at,
    }
  })
  const retro = new Map(
    cards
      .filter((p) => p.type === 'retrograde' && validCondition(p.type, p.key))
      .map((p) => [p.id, conditionFor({ condition_type: 'retrograde', condition_key: p.key })]),
  )
  const titles = memoryTitles((entries ?? []).map((e) => ({ ...e, saved: saved.get(e.id)?.title })))
  for (const e of entries ?? []) {
    const sky = skyById.get(e.id)
    const matches = cards.filter((p) =>
      p.type === 'lunar_phase'
        ? e.lunar_phase === p.key
        : p.type === 'lunar_sign'
          ? e.lunar_sign === p.key
          : p.type === 'aspect'
            ? sky?.aspects.includes(p.key)
            : days[p.id] && e.entry_date.startsWith(String(year))
              ? days[p.id].includes(e.entry_date)
              : retro.get(p.id)?.(e.entry_date),
    )
    for (const m of matches) m.count++
    const log = checks.get(e.entry_date)
    const title = e.title?.trim() || 'Journal entry'
    const excerpt = (e.body ?? '').slice(0, 320)
    const mood = e.mood_tag || log?.mood_tag || null
    records.push({
      id: e.id,
      day: e.entry_date,
      source: 'Journal',
      title: titles.get(e.id) ?? title,
      excerpt,
      mood,
      energy: log?.energy_level ?? null,
      sky: [
        e.lunar_phase && e.lunar_phase + ' Moon',
        e.lunar_sign && 'in ' + e.lunar_sign,
        ...matches
          .filter((p) => p.type === 'aspect' || p.type === 'retrograde')
          .map((p) => patternTitle(p.type, p.key)),
      ]
        .filter(Boolean)
        .join(' '),
      themes: themesFor(saved.get(e.id), [title, excerpt, mood].join(' ')),
      patterns: matches.map((m) => m.id),
    })
  }
  for (const c of captures ?? []) {
    const day = date.format(new Date(c.created_at))
    if (day > today) continue
    const excerpt = (c.captured_text ?? '').slice(0, 320)
    records.push({
      id: c.id,
      day,
      source: 'Conversation',
      title: excerpt.slice(0, 75) || 'Saved conversation',
      excerpt,
      sky: '',
      mood: null,
      energy: null,
      patterns: [],
      themes: classify(excerpt),
    })
  }
  for (const l of logs ?? []) {
    if (!l.mood_tag && !l.energy_level) continue
    records.push({
      id: l.log_date,
      day: l.log_date,
      source: 'Check-in',
      title: [l.mood_tag, l.energy_level && 'Energy ' + l.energy_level + '/5'].filter(Boolean).join(' · '),
      excerpt: '',
      mood: l.mood_tag,
      energy: l.energy_level,
      sky: l.lunar_phase ? l.lunar_phase + ' Moon' : '',
      patterns: [],
      themes: classify([l.mood_tag, l.energy_level && 'energy'].join(' ')),
    })
  }
  for (const p of cards) {
    const row = patterns.find((r) => r.id === p.id)!
    const permitted = new Set(records.filter((r) => r.patterns.includes(p.id)).map((r) => r.id))
    if (
      !permitted.size ||
      !Array.isArray(row.evidence) ||
      row.evidence.some(
        (e) => !e || typeof e !== 'object' || !('entry_id' in e) || !permitted.has(String(e.entry_id)),
      )
    )
      p.reading = ''
  }
  return {
    records: records.sort((a, b) => b.day.localeCompare(a.day)),
    cards,
    topics: Object.fromEntries(cards.map((p) => [p.id, topicsForSky(skyTopics, p.type, p.key, today)])),
    unread: (entries ?? []).some((e) => !saved.has(e.id) && readable(e)),
    days,
    today,
    year,
    partial: !entries || !captures || !logs || !skies,
  }
}
