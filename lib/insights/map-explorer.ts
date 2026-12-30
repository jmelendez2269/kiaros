import { addDays } from '../reflections/periods'
import { hub, kind, type Item, type Edge } from '../connections/model'
import { classify } from './pattern-explorer'
import { relatedTags, tagThemes } from './shared-themes'
import type { Hints } from '../connections/hints'
import type { Condition } from '../studies/model'
import { patternTitle } from './pattern-sky'
import type { Capture, Interval, Snapshot } from './map-history'
import type { ChartNode, ChartEdge } from './star-chart'

export function nameOf(n: Pick<ChartNode, 'kind' | 'label'>) {
  const label =
    n.kind === 'transit_aspect' && n.label.split(':').length === 3
      ? patternTitle('aspect', n.label)
      : n.label.replace(/[:_]/g, ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}
export function shared(data: Snapshot, ids: string[]) {
  if (!ids.length) return []
  const sets = ids.map((id) => new Set(data.nodes.find((n) => n.id === id)?.sampleCaptureIds))
  return [...sets[0]].filter((id) => sets.every((s) => s.has(id)))
}
export function route(edges: ChartEdge[], start: string, end: string) {
  const neighbors = new Map<string, string[]>()
  for (const { source, target } of edges) {
    for (const [a, b] of [
      [source, target],
      [target, source],
    ]) {
      if (!neighbors.has(a)) neighbors.set(a, [])
      neighbors.get(a)!.push(b)
    }
  }
  const seen = new Set([start]),
    queue = [[start]]
  for (const path of queue) {
    const last = path.at(-1)!
    if (last === end) return path
    for (const next of neighbors.get(last) ?? []) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push([...path, next])
      }
    }
  }
  return []
}
export function bridgesFor(data: Snapshot) {
  const pairs = new Set(data.edges.map((e) => JSON.stringify([e.source, e.target].sort())))
  const results: { ids: string[]; strength: number }[] = []
  for (const node of data.nodes.filter((n) => n.kind === 'theme')) {
    const lines = data.edges
      .filter((e) => e.source === node.id || e.target === node.id)
      .map((e) => ({ id: e.source === node.id ? e.target : e.source, count: e.weight }))
      .filter((e) => e.id.startsWith('theme:'))
    lines.forEach((a, i) => {
      for (const b of lines.slice(i + 1)) {
        if (!pairs.has(JSON.stringify([a.id, b.id].sort())))
          results.push({ ids: [a.id, node.id, b.id], strength: Math.min(a.count, b.count) })
      }
    })
  }
  return results.sort((a, b) => b.strength - a.strength)
}
export function findStars(nodes: ChartNode[], text: string) {
  const words = text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []
  const themes = classify(text).map((t) => t.toLowerCase())
  return nodes.filter((n) => {
    const label = nameOf(n).toLowerCase()
    return (
      label.includes(text.trim().toLowerCase()) ||
      themes.includes(label) ||
      words.some((w) => w.length > 2 && label === w)
    )
  })
}
export function around(day: string, today: string) {
  const size = Math.min(30, Math.round((Date.parse(today) - Date.parse(day)) / 86400000))
  if (size < 1) return null
  return {
    previous: { start: addDays(day, -size), end: addDays(day, -1) },
    current: { start: addDays(day, 1), end: addDays(day, size) },
  }
}
export const layers = ['Journal', 'Check-ins', 'Life events', 'Patterns', 'Research', 'Forecasts'] as const
export type Layer = (typeof layers)[number]
export type Context = {
  key: string
  layer: Layer
  title: string
  day: string | null
  href: string
  topics: string[]
  captures: string[]
  via: string[]
  suggested: string[]
  sky?: string
  skyDays?: string[]
  /** Matches suggested by theme or sky event, kept even outside the period shown. */
  related?: string[]
}

/** Suggests Mind map matches for the Forecasts and Research layers. */
export function suggestRelated(context: Context[], history: Capture[], hints: Hints) {
  const tags = [...new Set(history.flatMap((c) => c.topics.map((t) => t.kind + ':' + t.label)))]
  for (const c of context) {
    if (c.layer !== 'Forecasts' && c.layer !== 'Research') continue
    const h = hints[c.key]
    const [type, key] = h?.sky?.split('|') ?? []
    const sky = type ? ({ condition_type: type, condition_key: key } as Condition) : null
    const related = relatedTags(tags, h?.themes ?? tagThemes(c.title), sky)
    if (related.length) c.related = related
  }
  return context
}
export function contextFor(items: Item[], edges: Edge[], history: Capture[]) {
  const connections = new Map<string, string[]>()
  for (const { a, b } of edges)
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      if (!connections.has(x)) connections.set(x, [])
      connections.get(x)!.push(y)
    }
  const live = new Set(items.map((i) => i.key))
  const tags = new Map(history.map((c) => ['capture:' + c.id, c.topics.map((t) => t.kind + ':' + t.label)]))
  const all = [...new Set([...tags.values()].flat())]
  return items.flatMap((item): Context[] => {
    const { key, label, day, detail } = item
    if (detail === 'Constellation') return []
    const type = kind(key),
      id = key.split(':')[1]
    const layer =
      type === 'entry'
        ? 'Journal'
        : type === 'pattern'
          ? 'Patterns'
          : type === 'forecast' || type === 'take'
            ? 'Forecasts'
            : type === 'moment'
              ? detail === 'Study'
                ? 'Research'
                : 'Life events'
              : null
    if (!layer) return []
    const links = (connections.get(key) ?? []).filter((k) => live.has(k))
    const captures = links.filter((k) => tags.has(k)).map((k) => k.slice(8))
    const topics = links.filter((k) => k.startsWith('topic:')).map((k) => k.slice(6))
    const via = links
      .filter((k) => k.startsWith('entry:') || k.startsWith('moment:') || k.startsWith('pattern:'))
      .flatMap((k) => connections.get(k) ?? [])
      .filter((k) => tags.has(k))
      .map((k) => k.slice(8))
    const suggested =
      layer === 'Forecasts'
        ? []
        : all.filter(
            (t) =>
              t.startsWith('theme:') &&
              classify(label).some((x) => x.toLowerCase() === t.slice(6).toLowerCase()),
          )
    const href =
      type === 'pattern'
        ? '/insights/map#pattern-' + id
        : type === 'entry'
          ? '/journal?entry=' + id
          : type === 'forecast'
            ? '/forecasts?open=' + id
          : type === 'take'
            ? '/forecasts/topic/' + id
            : layer === 'Research'
              ? '/insights/research?study=' + id
              : hub(key)
    return [
      {
        key,
        day,
        title: type === 'pattern' ? patternTitle(detail ?? '', label) : label,
        via,
        layer,
        topics,
        captures,
        suggested,
        href,
        sky: type === 'entry' ? (detail ?? '') : undefined,
      },
    ]
  })
}
export function matchesFor(
  context: Context[],
  selected: string[],
  ids: string[],
  dates: Map<string, string>,
  period: Interval,
) {
  const days = new Set(ids.map((id) => dates.get(id))),
    hits = new Set(ids)
  return context
    .flatMap((c) => {
      const skyDay = c.skyDays?.find((d) => days.has(d))
      const related = selected.length > 0 && selected.every((t) => c.related?.includes(t))
      if (!skyDay && !related && c.day && (c.day < period.start || c.day > period.end)) return []
      const reason = skyDay
        ? 'Same sky recorded in a journal that day'
        : c.captures.some((id) => hits.has(id))
          ? 'Linked to this conversation'
          : selected.length && selected.every((t) => c.topics.includes(t))
            ? 'Linked to the selected stars'
            : c.via.some((id) => hits.has(id))
              ? 'Through a shared link'
              : c.day && days.has(c.day) && c.layer !== 'Forecasts'
                ? 'Same day'
                : related
                ? selected[0].startsWith('transit_aspect:') ? 'Possible match · same sky event' : 'Possible match · related theme'
              : selected.length && selected.every((t) => c.suggested.includes(t))
                  ? 'Possible title match'
                  : ''
      return reason ? [{ ...c, day: skyDay ?? c.day, reason }] : []
    })
    .sort(
      (a, b) =>
        Number(b.reason.startsWith('Linked')) - Number(a.reason.startsWith('Linked')) ||
        (b.day ?? '').localeCompare(a.day ?? ''),
    )
}
