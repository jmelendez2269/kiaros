import { addDays } from '../reflections/periods'
import { rangeStart, type ChartNode, type ChartEdge, type TopicKind } from './star-chart'

export type MapPeriod = '30d' | 'quarter' | 'year' | 'all'
export type Capture = { id: string; day: string; topics: { kind: TopicKind; label: string }[] }
export type Collection = { key: string; name: string; topics: string[] }
export type Interval = { start: string; end: string }
export function windowsFor(range: MapPeriod, today: string, first: string) {
  const start = range === 'all' ? first : rangeStart(range, today)!
  const days = 1 + Math.round((Date.parse(today) - Date.parse(start)) / 86400000)
  return { current: { start, end: today }, previous: { start: addDays(start, -days), end: addDays(start, -1) } }
}
export function timeline(period: Interval) {
  const dates = [period.start]
  let month = period.start.slice(0, 7)
  while (month < period.end.slice(0, 7)) {
    const d = new Date(month + '-01T00:00:00Z')
    d.setUTCMonth(d.getUTCMonth() + 1)
    month = d.toISOString().slice(0, 7)
    dates.push(month + '-01')
  }
  return dates.map((d, i) => (dates[i + 1] ? addDays(dates[i + 1], -1) : period.end))
}
export function chartFor(history: Capture[], period: Interval, filter?: string[]) {
  const allowed = filter ? new Set(filter) : null
  const nodes = new Map<
    string,
    ChartNode & { sampleCaptureIds: string[]; months: { month: string; count: number }[] }
  >()
  const edges = new Map<string, ChartEdge>()
  const months = new Map<string, Map<string, number>>()
  let captureCount = 0
  for (const capture of history) {
    if (capture.day < period.start || capture.day > period.end) continue
    const ids = new Set<string>()
    for (const t of capture.topics) {
      const id = t.kind + ':' + t.label
      if (ids.has(id) || (allowed && !allowed.has(id))) continue
      ids.add(id)
      if (!nodes.has(id)) {
        nodes.set(id, { ...t, id, count: 0, sampleCaptureIds: [], months: [] })
        months.set(id, new Map())
      }
      const node = nodes.get(id)!
      node.count++
      node.sampleCaptureIds.push(capture.id)
      const month = capture.day.slice(0, 7),
        counts = months.get(id)!
      counts.set(month, (counts.get(month) ?? 0) + 1)
    }
    if (!ids.size) continue
    captureCount++
    const keys = [...ids].sort()
    for (let i = 0; i < keys.length; i++)
      for (let j = i + 1; j < keys.length; j++) {
        const source = keys[i],
          target = keys[j],
          key = JSON.stringify([source, target])
        if (!edges.has(key)) edges.set(key, { source, target, weight: 0 })
        edges.get(key)!.weight++
      }
  }
  for (const node of nodes.values())
    node.months = Array.from(months.get(node.id)!, ([month, count]) => ({ month, count }))
      .sort((a, b) => b.count - a.count || b.month.localeCompare(a.month))
      .slice(0, 3)
  return {
    nodes: [...nodes.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    edges: [...edges.values()].sort((a, b) => b.weight - a.weight),
    captureCount,
  }
}
export type Snapshot = ReturnType<typeof chartFor>
export function compareMaps(current: Snapshot, previous: Snapshot) {
  const before = new Map(previous.nodes.map((n) => [n.id, n.count]))
  const after = new Map(current.nodes.map((n) => [n.id, n.count]))
  const all = new Map([...previous.nodes, ...current.nodes].map((n) => [n.id, n]))
  return [...all.values()]
    .map((n) => ({
      id: n.id,
      label: n.label,
      kind: n.kind,
      was: before.get(n.id) ?? 0,
      now: after.get(n.id) ?? 0,
    }))
    .sort(
      (a, b) =>
        Math.abs(b.now - b.was) - Math.abs(a.now - a.was) || b.now - a.now || a.label.localeCompare(b.label),
    )
}
