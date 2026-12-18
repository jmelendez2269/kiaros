import { kind, type Item, type Edge } from '../connections/model'
import { covers, type Source } from './compare'
import type { Reading } from './perspectives'

// A shared date alone does not establish a common event. Use same-day connected
// components and refuse to bridge via records outside the visible selection.
export function storyGroups(records: Item[], edges: Pick<Edge, 'a' | 'b'>[]) {
  const byKey = new Map(records.filter((r) => r.day).map((r) => [r.key, r]))
  const links = new Map<string, string[]>()
  for (const { a, b } of edges) {
    if (!byKey.has(a) || byKey.get(a)?.day !== byKey.get(b)?.day) continue
    links.set(a, [...(links.get(a) ?? []), b])
    links.set(b, [...(links.get(b) ?? []), a])
  }
  const rank = (r: Item) =>
    kind(r.key) === 'entry' ? 0 : r.detail === 'Milestone' ? 1 : kind(r.key) === 'capture' ? 3 : 2
  const groups: Item[][] = []
  for (const first of byKey.values()) {
    const pending = [first.key],
      group: Item[] = []
    while (pending.length) {
      const key = pending.pop()!
      const item = byKey.get(key)
      if (!item) continue
      byKey.delete(key)
      group.push(item)
      pending.push(...(links.get(key) ?? []))
    }
    groups.push(group.sort((a, b) => rank(a) - rank(b)))
  }
  return groups.sort((a, b) => rank(a[0]) - rank(b[0]))
}

// Rank actual links ahead of period coverage. No prediction or tag matching here.
export function storySources(rows: Reading[], records: Item[], date: string) {
  const keys = new Set(records.filter((i) => i.day === date).map((i) => i.key))
  const links: { source: Source; linked: boolean }[] = []
  for (const { source, linked } of rows) {
    const direct = linked.some((i) => keys.has(i.key))
    if (direct || covers(source, date)) links.push({ source, linked: direct })
  }
  return links.sort((a, b) => Number(b.linked) - Number(a.linked))
}

export function yearStrip(year: string, records: Item[], rows: Reading[]) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return months.map((name, i) => {
    const id = year + '-' + String(i + 1).padStart(2, '0')
    const memories = records.filter((r) => r.day?.startsWith(id))
    const count = rows.filter(
      ({ source: s }) => s.starts.slice(0, 7) <= id && s.ends.slice(0, 7) >= id,
    ).length
    return { id, name, memories, forecasts: count }
  })
}
