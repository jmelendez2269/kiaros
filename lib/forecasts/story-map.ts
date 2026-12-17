import type { Item } from '../connections/model'
import type { Reading } from './perspectives'
import type { SharedRecord } from './perspective-graph'
import { covers, type Source } from './compare'

// Sort adjacent forecasts into comparable windows. An exact match of dates alone
// never establishes a connection with a journal entry.
export function storyBranches(rows: Reading[], records: Item[], shared: SharedRecord[], ids: Set<string>) {
  const sources = rows.map((r) => r.source).filter((s) => ids.has(s.id))
  const links = new Map(rows.map((r) => [r.source.id, new Set(r.linked.map((i) => i.key))]))
  for (const { item, ids } of shared) for (const id of ids) links.get(id)?.add(item.key)
  const windows = new Map<string, Source[]>()
  for (const source of sources) {
    const windowKey = source.starts + '/' + source.ends
    const group = windows.get(windowKey) ?? []
    group.push(source)
    windows.set(windowKey, group)
  }
  const groups = [...windows.values()].sort((a, b) => b[0].starts.localeCompare(a[0].starts))
  const pairs: Source[][] = []
  const singles: Source[] = []
  for (const group of groups) {
    const rest = [...group]
    while (rest.length > 1) {
      const left = rest.shift()!
      const n = rest.findIndex((s) => s.astrologer !== left.astrologer)
      pairs.push([left, ...rest.splice(Math.max(0, n), 1)])
    }
    singles.push(...rest)
  }
  for (let i = 0; i < singles.length; i += 2) pairs.push(singles.slice(i, i + 2))
  return pairs
    .map((pair) => {
      const memories = records
        .flatMap((item) => {
          if (!item.day) return []
          const by = pair.filter((s) => links.get(s.id)?.has(item.key) && covers(s, item.day!))
          return by.length ? [{ item, by }] : []
        })
        .sort((a, b) => b.by.length - a.by.length || b.item.day!.localeCompare(a.item.day!))
      return { pair, memories }
    })
    .sort((a, b) => (b.memories[0]?.by.length ?? 0) - (a.memories[0]?.by.length ?? 0))
}
