import type { Item } from '../connections/model'
import { perspective, tagsIn, themes, type Source } from './compare'
import type { Reading } from './perspectives'

export type SharedMemory = { item: Item; ids: string[] }

// Prefer a comparable date range and distinct voices. Shared topics never imply consensus.
function selectPair(sources: Source[]) {
  const windows = new Map<string, Source>()
  const first = sources[0]
  const identity = (s: Source) => s.channel || s.astrologer.trim().toLowerCase()
  let alternative: Source | undefined
  for (const source of sources) {
    const key = source.starts + '/' + source.ends
    const prior = windows.get(key)
    if (prior && identity(source) !== identity(prior)) return [prior, source]
    if (!prior) windows.set(key, source)
    if (!alternative && identity(source) !== identity(first)) alternative = source
  }
  return alternative ? [first, alternative] : sources.slice(0, 2)
}

export function discover(rows: Reading[], records: Item[], shared: SharedMemory[], today: string) {
  const sources = rows.map((r) => r.source)
  const topics = themes(sources)
  const visible = new Set(records.filter((i) => i.day && i.day <= today).map((i) => i.key))
  const memories = shared
    .filter((m) => visible.has(m.item.key))
    .sort((a, b) => b.item.day!.localeCompare(a.item.day!))
  let featured = topics[0]
  let memory: Item | undefined
  for (const { item, ids } of memories) {
    const linked = new Set(ids)
    const matches = topics
      .map(([tag, group]): [string, Source[]] => [tag, group.filter((s) => linked.has(s.id))])
      .filter(([, group]) => group.length >= 2)
    if (!matches.length) continue
    const hints = tagsIn(item.label, true)
    featured = matches.find(([tag]) => hints.has(tag)) ?? matches[0]
    memory = item
    break
  }
  const tag = featured?.[0]
  const cards = selectPair(featured?.[1] ?? sources).map((source) => {
    const text = tag ? perspective(source.note, tag, source.origin === 'import') : source.note
    const excerpt = text
      .split('\n')
      .map((line) => line.replace(/^(?:#[\p{L}\p{N}_-]+\s*)+/u, '').trim())
      .find(Boolean)
    return { source, excerpt }
  })
  return { tag, cards, memory, topics }
}
