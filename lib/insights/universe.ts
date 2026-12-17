import { forceSimulation, forceCollide, forceLink, forceX, forceY } from 'd3-force-3d'
import { addDays } from '../reflections/periods'
import { KIND_META, monthLabel } from './star-chart'
import { bridgesFor, nameOf, type Context } from './map-explorer'
import type { Snapshot, Interval } from './map-history'

export const views = ['Universe', 'Emotions', 'Astrology', 'Timeline', 'Life events', 'Hidden links'] as const
export type View = (typeof views)[number]
export const hints: Record<View, string> = {
  Universe: 'Drag to travel. Tap a star for memories or double-click to grow a branch.',
  Emotions: 'Gold stars are moods. Follow a line to see which themes came up with them.',
  Astrology: 'Blue stars show chart tags and Moon phases from journals on the same day.',
  Timeline: 'Follow the months from left to right. Select a month to read its saves.',
  'Life events': 'Select a milestone to see conversations linked to it or saved that day.',
  'Hidden links': 'Dotted lines connect themes through a third star. Follow each solid line for evidence.',
}
export type Point = {
  id: string
  title: string
  ids: string[]
  color: string
  x: number
  y: number
  kind: string
  href?: string
  reason?: string
  legs?: string[]
  primary: boolean
  recent: boolean
  fresh: boolean
}
export type Segment = { a: string; b: string; count: number; via?: string }
export function scene(
  data: Snapshot,
  view: View,
  dates: Map<string, string>,
  period: Interval,
  context: Context[],
  branches: string[],
  pins: string[],
  keep: string[],
) {
  const nodes: Point[] = [],
    links: Segment[] = []
  const latest = addDays(period.end, -29)
  const index = new Map(data.nodes.map((n) => [n.id, n]))
  const bridges = view === 'Hidden links' ? bridgesFor(data).slice(0, 5) : []
  const main = data.nodes.filter((n) =>
    view === 'Emotions'
      ? n.kind === 'mood'
      : view === 'Astrology'
        ? n.kind.endsWith('_aspect')
        : view === 'Hidden links'
          ? bridges.some((b) => b.ids.includes(n.id))
          : n.kind === 'theme',
  )
  const focusSet = new Set(main.map((n) => n.id))
  const include = new Set([...keep, ...pins, ...branches, ...main.slice(0, 24).map((n) => n.id)])
  if (view === 'Universe') for (const n of data.nodes.slice(0, 16)) include.add(n.id)
  for (const id of branches)
    for (const e of data.edges) {
      if (e.source === id) include.add(e.target)
      if (e.target === id) include.add(e.source)
    }
  if (view === 'Emotions' || view === 'Astrology')
    for (const n of data.nodes.filter((n) => n.kind === 'theme').slice(0, 7)) include.add(n.id)
  function put(
    id: string,
    title: string,
    ids: string[],
    color: string,
    kind: string,
    primary: boolean,
    reason?: string,
    href?: string,
  ) {
    const days = ids.map((i) => dates.get(i)!)
    nodes.push({
      id,
      title,
      ids,
      color,
      kind,
      primary,
      reason,
      href,
      x: 0,
      y: 0,
      recent: days.some((d) => d >= latest),
      fresh: days.length > 0 && days.every((d) => d >= latest),
    })
  }
  for (const id of [...include].slice(0, 80)) {
    const n = index.get(id)
    if (n)
      put(
        id,
        nameOf(n),
        n.sampleCaptureIds,
        n.kind === 'mood' ? '#ffbd73' : n.kind === 'theme' ? '#c1a1ff' : KIND_META[n.kind].color,
        n.kind,
        focusSet.has(id),
      )
  }
  const visible = new Set(nodes.map((n) => n.id))
  const ids = [...new Set(data.nodes.flatMap((n) => n.sampleCaptureIds))].sort((a, b) =>
    dates.get(b)!.localeCompare(dates.get(a)!),
  )
  if (view === 'Timeline' || view === 'Astrology') {
    const groups = new Map<string, Set<string>>()
    const byDay = new Map<string, Set<string>>()
    if (view === 'Astrology')
      for (const c of context) {
        if (c.layer !== 'Journal' || !c.day || !c.sky) continue
        const phase = c.sky.includes(' · ') ? c.sky.split(' · ')[0] : ''
        if (!phase) continue
        if (!byDay.has(c.day)) byDay.set(c.day, new Set())
        byDay.get(c.day)!.add(phase)
      }
    for (const id of ids) {
      const day = dates.get(id)!
      for (const label of view === 'Timeline' ? [day.slice(0, 7)] : (byDay.get(day) ?? [])) {
        if (!groups.has(label)) groups.set(label, new Set())
        groups.get(label)!.add(id)
      }
    }
    for (const [label, set] of [...groups].slice(0, 24).reverse()) {
      const time = view === 'Timeline'
      put(
        'group:' + label,
        time ? monthLabel(label) : label + ' Moon',
        [...set],
        time ? '#9ce2cc' : '#99d7ff',
        time ? 'month' : 'moon',
        true,
        time ? 'Saved during this month' : 'Moon phase recorded in a journal on the same day',
      )
    }
  }
  if (view === 'Life events')
    for (const item of context
      .filter((c) => c.layer === 'Life events' && c.day && c.day >= period.start && c.day <= period.end)
      .sort((a, b) => b.day!.localeCompare(a.day!))
      .slice(0, 24)) {
      const found = ids.filter(
        (id) => item.captures.includes(id) || item.via.includes(id) || dates.get(id) === item.day,
      )
      put(
        item.key,
        item.title,
        found,
        '#f5bcab',
        'event',
        true,
        item.day + ' · Linked directly, through another record or saved that day',
        item.href,
      )
    }
  const grouped = nodes.filter((n) => n.reason)
  for (const g of grouped) {
    const samples = new Set(g.ids)
    for (const n of nodes.filter((n) => !n.reason && n.kind === 'theme')) {
      const count = n.ids.filter((id) => samples.has(id)).length
      if (count) links.push({ a: g.id, b: n.id, count })
    }
  }
  for (const e of data.edges) {
    if (!visible.has(e.source) || !visible.has(e.target)) continue
    if (
      view !== 'Universe' &&
      !branches.includes(e.source) &&
      !branches.includes(e.target) &&
      !keep.includes(e.source) &&
      !keep.includes(e.target)
    ) {
      if (view === 'Timeline' || view === 'Life events') continue
      if (!focusSet.has(e.source) && !focusSet.has(e.target)) continue
    }
    links.push({ a: e.source, b: e.target, count: e.weight })
  }
  for (const {
    ids: [a, via, b],
  } of bridges)
    if (visible.has(a) && visible.has(b) && visible.has(via) && !links.some((l) => l.a === a && l.b === b))
      links.push({ a, b, via, count: 0 })
  nodes.sort(
    (a, b) =>
      Number(b.primary) - Number(a.primary) || b.ids.length - a.ids.length || a.id.localeCompare(b.id),
  )
  const lookup = new Map(nodes.map((n, i) => [n.id, i]))
  nodes.forEach((n, i) => {
    const r = 110 * Math.sqrt(i)
    n.x = r * Math.cos(i * 2.4)
    n.y = r * Math.sin(i * 2.4)
    if (view === 'Timeline') {
      const j = grouped.indexOf(n)
      const k = j < 0 ? i - grouped.length : j
      const length = j < 0 ? nodes.length - grouped.length : grouped.length
      const cols = Math.min(5, length)
      n.x = ((k % cols) - (cols - 1) / 2) * 148
      n.y = (j < 0 ? Math.ceil(grouped.length / 5) * 116 + 52 : 0) + Math.floor(k / 5) * 116
    }
  })
  if (view !== 'Timeline') {
    const edges = links
      .filter((l) => !l.via)
      .map((l) => ({ source: lookup.get(l.a)!, target: lookup.get(l.b)! }))
    forceSimulation(nodes)
      .stop()
      .force('x', forceX(0).strength(0.1))
      .force('y', forceY(0).strength(0.1))
      .force('links', forceLink(edges).distance(170).strength(0.14))
      .force('spread', forceCollide(76))
      .tick(110)
  }
  return { nodes, links }
}
export function insights(data: Snapshot, dates?: Map<string, string>, end?: string) {
  const index = new Map(data.nodes.map((n) => [n.id, n]))
  const name = (id: string) => nameOf(index.get(id)!)
  const pairs = data.edges
    .filter((e) => e.source.startsWith('theme:') && e.target.startsWith('theme:'))
    .slice(0, 4)
  const cards = pairs.map((e) => {
    const [a, b] = [e.source, e.target].sort((a, b) => index.get(b)!.count - index.get(a)!.count)
    return {
      ids: [a, b],
      text:
        e.weight +
        ' of ' +
        index.get(a)!.count +
        ' saves about ' +
        name(a) +
        ' also mention ' +
        name(b) +
        '.',
    }
  })
  if (dates && end) {
    const recent = addDays(end, -29)
    const moods = data.nodes.filter((n) => n.kind === 'mood')
    const fresh = data.nodes.find(
      (n) => n.kind === 'theme' && n.count >= 2 && n.sampleCaptureIds.every((id) => dates.get(id)! >= recent),
    )
    const quiet = data.nodes.find(
      (n) => n.kind === 'theme' && n.sampleCaptureIds.every((id) => dates.get(id)! < recent),
    )
    if (moods[0])
      cards.splice(1, 0, {
        ids: [moods[0].id],
        text:
          nameOf(moods[0]) + ' appears in ' + moods[0].count + ' saves. What did those days have in common?',
      })
    if (fresh)
      cards.splice(2, 0, {
        ids: [fresh.id],
        text:
          'All ' + fresh.count + ' saves about ' + nameOf(fresh) + ' fall in the final 30 days of this view.',
      })
    if (quiet)
      cards.splice(2, 0, {
        ids: [quiet.id],
        text: 'It’s been at least a month since ' + nameOf(quiet) + ' appeared. What changed?',
      })
  }
  return cards
}
