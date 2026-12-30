import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadBlueprintForYear, type LoadedBlueprint } from '@/lib/blueprint/load'
import { loadEdges, loadItems } from '@/lib/connections/load'
import { kind, type Item } from '@/lib/connections/model'
import { loadTopic } from '@/lib/forecasts/load-topics'
import { chartNoteFor, skyEventsForYear } from '@/lib/forecasts/sky-events'
import { conditionOfCycle } from '@/lib/forecasts/topics'
import { loadThemes } from '@/lib/insights/load-themes'
import { themesFor } from '@/lib/insights/shared-themes'
import { humanizeLunarPhase } from '@/lib/journal/intelligence'
import type { RecalledMemory } from '@/lib/journal/memory-retrieval'
import { excerpt, rankMemories, recallWindows, type SkyEcho } from '@/lib/journal/recall-score'
import { loadCachedPeriodReview } from '@/lib/period-review/cache'
import { periodReviewServerFlagEnabled } from '@/lib/period-review/flag'
import { addDays, latestClosedMonth, latestClosedQuarter, periodFor, periodLabel, periodReviewHref, previousPeriod, type PeriodReviewPeriod } from '@/lib/period-review/periods'
import { collectiveCycles, loadNatalChart, personalCyclesBetween } from '@/lib/sky-cycles/load'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import { natalDegrees, themeOfQuestion } from '@/lib/studies/insight'
import { label, type Condition } from '@/lib/studies/model'
import { conditionFor } from '@/lib/studies/sky'
import type { NatalChart } from '@/types/blueprint'
import { includesForecasts, loadContextMaterial } from './load'
import { readQuestion, type Asked, type Window } from './question'
import { nextPlanYear, pickReviews, pickStudies, pickThreads, pickTopics, planSlice, threadsOf, type AnswerContext, type Focus, type LookBack, type PlanSlice, type Thread } from './select'
import { allowedContext, studyProgress, type ContextTopic, type StudyProgress } from './shared'

const quiet = <T>(what: string, work: Promise<T> | (() => T), fallback: T): Promise<T> =>
  Promise.resolve().then(() => (typeof work === 'function' ? (work as () => T)() : work)).catch((e) => {
    console.error(`[context] ${what} unavailable`, e instanceof Error ? e.message : '')
    return fallback
  })
const overlaps = (c: SkyCycle, w: { from: string; to: string }) => c.startDate <= w.to && c.endDate >= w.from
const MAJOR = new Set(['retrograde', 'eclipse', 'ingress', 'personal_transit'])

async function threads(db: SupabaseClient, forecasts: boolean, studies: StudyProgress[], focus: string | null): Promise<Thread[]> {
  const edges = await loadEdges()
  if (!edges.length) return []
  const keys = new Set(edges.flatMap((e) => [e.a, e.b]))
  const items: Item[] = (await loadItems()).filter((i) => keys.has(i.key))
  const entryIds = items.filter((i) => kind(i.key) === 'entry').map((i) => i.key.slice(6)).slice(0, 150)
  const allowed = entryIds.length ? await db.from('journal_entries').select('id').eq('include_in_stelloquy', true).in('id', entryIds) : { data: [] }
  const nameable = new Set<string>([...(allowed.data ?? []).map((e: { id: string }) => 'entry:' + e.id), ...studies.map((s) => 'moment:' + s.id)])
  for (const i of items) {
    const k = kind(i.key)
    if (k === 'capture' || k === 'topic' || k === 'pattern' || (forecasts && (k === 'forecast' || k === 'take'))) nameable.add(i.key)
  }
  return threadsOf(items, edges, nameable, focus)
}

async function lookBacks(db: SupabaseClient, userId: string, today: string, w: Window | null): Promise<LookBack[]> {
  if (!periodReviewServerFlagEnabled()) return []
  const latest = latestClosedMonth(today)
  const periods: PeriodReviewPeriod[] = w && w.from <= today
    ? [periodFor('month', +w.from.slice(0, 4), +w.from.slice(5, 7)), periodFor('month', +w.to.slice(0, 4), +w.to.slice(5, 7)), latest]
    : [latest, previousPeriod(latest), latestClosedQuarter(today)]
  const unique = periods.filter((p, i) => periods.findIndex((o) => o.kind === p.kind && o.periodStart === p.periodStart) === i)
  const rows = await Promise.all(unique.map(async (p): Promise<LookBack | null> => {
    const entry = await loadCachedPeriodReview(userId, p)
    if (!entry?.summary?.trim()) return null
    // Look backs read Insights entries. Pass one on only when Stelloquy may read all of them too.
    const held = await db.from('journal_entries').select('id', { count: 'exact', head: true })
      .eq('include_in_insights', true).eq('include_in_stelloquy', false).gte('entry_date', p.periodStart).lte('entry_date', p.periodEnd)
    if (held.error || held.count) return null
    return { label: periodLabel(p), from: p.periodStart, to: p.periodEnd, summary: entry.summary, href: periodReviewHref(p.kind, p.planYear, p.index) }
  }))
  return rows.filter((r): r is LookBack => !!r)
}

async function plans(userId: string, today: string, w: Window | null, current: LoadedBlueprint | null): Promise<PlanSlice[]> {
  const next = nextPlanYear(today)
  const asked = w ? +w.from.slice(0, 4) : null
  const years = [...new Set([next, asked].filter((y): y is number => y !== null))]
  const loaded = await Promise.all(years.map((y) => (current?.planYear === y ? current : loadBlueprintForYear(userId, y, false))))
  return loaded.flatMap((b) => {
    if (!b) return []
    const slice = planSlice(b.blueprint, b.planYear, w, b.planYear === next && b.planYear !== current?.planYear)
    return slice ? [slice] : []
  })
}

function skyLines(cycles: SkyCycle[], w: Window, chart: NatalChart | null) {
  const here = cycles.filter((c) => MAJOR.has(c.kind) && overlaps(c, w))
  const events = [...new Set([+w.from.slice(0, 4), +w.to.slice(0, 4)])].flatMap((y) => skyEventsForYear(here.filter((c) => c.scope === 'collective'), here.filter((c) => c.scope === 'personal'), y))
    .filter((e, i, all) => all.findIndex((o) => o.id === e.id) === i)
  return [...events.filter((e) => e.personal), ...events.filter((e) => !e.personal)].slice(0, 8).map((e) => {
    const note = chart && !chart.birthTimeUnknown ? chartNoteFor(e, chart) : null
    return `${e.title}, ${e.startDate} to ${e.endDate}${note ? `. ${note}` : ''}`
  })
}

function matcher(c: Condition, chart: NatalChart | null) {
  const natal = natalDegrees(chart, c)
  return c.condition_type === 'aspect' && natal == null ? null : conditionFor({ ...c, natal_degrees: natal })
}

type Row = { id: string; entry_date: string; title: string | null; body: string; lunar_phase: string | null; lunar_sign: string | null; memory_pinned: boolean }
const COLS = 'id,entry_date,title,body,lunar_phase,lunar_sign,memory_pinned'

async function memories(db: SupabaseClient, a: Asked, today: string, matched: RecalledMemory[], areas: { name: string; goals: string[] }[],
  conditions: Condition[], chart: NatalChart | null, ctx: AnswerContext): Promise<RecalledMemory[]> {
  const base = () => db.from('journal_entries').select(COLS).eq('include_in_stelloquy', true).lte('entry_date', today).order('entry_date', { ascending: false })
  const dated = recallWindows(a.window, today)
  const [recent, saved, ...more] = await Promise.all([
    base().limit(120), loadThemes(db),
    ...dated.map((w) => base().gte('entry_date', w.from).lte('entry_date', w.to).limit(60)),
    ...(matched.length ? [base().in('id', matched.map((m) => m.id))] : []),
  ])
  if (recent.error) throw Error(recent.error.code)
  const rows = [...new Map([recent, ...more].flatMap((r) => (r.data ?? []) as Row[]).map((r) => [r.id, r])).values()]
  const skies: SkyEcho[] = []
  for (const c of conditions) {
    const test = matcher(c, chart)
    if (!test) continue
    const stored = new Map(rows.map((r) => [r.entry_date, r]))
    skies.push({ label: label(c), strong: true, matches: (d) => {
      const r = stored.get(d)
      if (c.condition_type === 'lunar_phase' && r?.lunar_phase) return humanizeLunarPhase(r.lunar_phase) === c.condition_key
      if (c.condition_type === 'lunar_sign' && r?.lunar_sign) return r.lunar_sign === c.condition_key
      return test(d)
    } })
  }
  const now = a.window ?? { from: today, to: today }
  for (const c of (skies.length ? [] : collectiveCycles()).filter((c) => (c.kind === 'retrograde' || c.kind === 'eclipse') && overlaps(c, now)).slice(0, 3)) {
    const before = collectiveCycles().filter((o) => o.familyKey === c.familyKey && o.endDate < c.startDate)
    skies.push({ label: c.title, strong: a.returning, matches: (d) => before.some((o) => o.startDate <= d && o.endDate >= d) })
  }
  const themes = [...ctx.topics.flatMap((t) => t.theme ?? []), ...ctx.studies.flatMap((s) => themeOfQuestion(s.question) ?? [])]
  return rankMemories({
    candidates: rows.map((r) => ({ id: r.id, entry_date: r.entry_date, title: r.title?.trim() || saved.get(r.id)?.title || null, body: r.body, themes: themesFor(saved.get(r.id), `${r.title ?? ''} ${r.body}`), pinned: r.memory_pinned })),
    asked: a, today, matched: matched.map((m) => m.id), areas, skies, themes: a.sky.length ? [] : themes.slice(0, 3),
  }).map((r) => ({ id: r.id, entry_date: r.entry_date, title: r.title?.slice(0, 160) ?? null, body: excerpt(r.body, a.words), mood_tag: null, is_ritual: false, why: r.why.join(', ') || undefined }))
}

/** Everything Stelloquy may draw on for one question. Each part is optional and fails quietly. */
export async function contextForQuestion(input: {
  db: SupabaseClient; userId: string; question: string; today: string; focus: Focus | null
  blueprint: LoadedBlueprint | null; areas: { name: string; goals: string[] }[]
  /** Full-text matches, or null when relevance recall is off. */
  matched: RecalledMemory[] | null
}): Promise<{ context: AnswerContext; memories: RecalledMemory[] | null }> {
  const { db, userId, today, focus } = input
  const a = readQuestion(input.question, today)
  const forecasts = await includesForecasts(userId)
  const focused = focus?.kind === 'take' && forecasts ? await quiet('topic', loadTopic(userId, focus.id), null) : null
  if (focused) a.window = { from: focused.period_start, to: focused.period_end, label: 'these dates' }
  const w = a.window
  const from = w && w.from < addDays(today, -120) ? w.from : addDays(today, -120)
  const to = w && w.to > addDays(today, 400) ? w.to : addDays(today, 400)

  const [material, chart, reviews, plan] = await Promise.all([
    quiet('shared context', loadContextMaterial(userId, from, to, { shared: true, forecasts }), { topics: [] as ContextTopic[], studies: [], answers: [] }),
    quiet('chart', loadNatalChart(userId), null),
    quiet('look backs', lookBacks(db, userId, today, w), []),
    quiet('blueprint', plans(userId, today, w, input.blueprint), []),
  ])
  const all = allowedContext({
    topics: focused && !material.topics.some((t) => t.id === focused.id) ? [focused, ...material.topics] : material.topics,
    studies: material.studies.map((s) => studyProgress(s, material.answers)),
  }, forecasts)
  const cycles = w ? await quiet('sky', () => [...collectiveCycles(), ...(chart ? personalCyclesBetween(chart, w.from, w.to) : [])], [] as SkyCycle[]) : []
  const context: AnswerContext = {
    window: w,
    sky: w ? await quiet('sky', () => skyLines(cycles, w, chart), []) : [],
    plans: plan,
    topics: pickTopics(all.topics, a, today, focus),
    studies: pickStudies(all.studies, a, focus),
    threads: pickThreads(await quiet('connections', threads(db, forecasts, all.studies, focus?.kind === 'thread' ? focus.id : null), []), a, focus),
    reviews: pickReviews(reviews, a),
  }
  const conditions: Condition[] = [...a.sky]
  const lead = focused ? conditionOfCycle(focused.cycle_id) : focus?.kind === 'study' ? all.studies.find((s) => s.id === focus.id) : null
  if (lead) conditions.unshift({ condition_type: lead.condition_type as Condition['condition_type'], condition_key: lead.condition_key })
  const recalled = input.matched ? await quiet('recall', memories(db, a, today, input.matched, input.areas, conditions.slice(0, 2), chart, context), input.matched) : null
  return { context, memories: recalled }
}
