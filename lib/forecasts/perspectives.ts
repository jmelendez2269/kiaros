import { kind, type Item } from '../connections/model'
import { type Source, type compareDay } from './compare'
export type Reading = Omit<ReturnType<typeof compareDay>['cards'][number], 'choices'>
export function sourceMatches(s: Source, query: string) {
  const words = query.toLowerCase().trim().split(/\s+/)
  const text = [s.astrologer, s.title, s.cadence, s.starts, s.ends].join(' ').toLowerCase()
  return words.every((word) => text.includes(word))
}
// Keep explicit links separate from records that simply overlap the period.
export function linkedMemories(rows: Reading[], records: Item[]) {
  const visible = new Set(records.map((i) => i.key))
  const sources = new Map<string, Source[]>()
  for (const row of rows)
    for (const item of row.linked) {
      if (!visible.has(item.key)) continue
      sources.set(item.key, [...(sources.get(item.key) ?? []), row.source])
    }
  return sources
}
export function memoryName(item: Item, records: Item[], links: { a: string; b: string }[]) {
  if (kind(item.key) !== 'capture') return item.label
  const connected = new Set(links.flatMap(({ a, b }) => (a === item.key ? [b] : b === item.key ? [a] : [])))
  const journal = records.find((r) => kind(r.key) === 'entry' && connected.has(r.key) && r.day === item.day)
  return journal ? 'Conversation linked to ' + journal.label : item.label
}
export function themeGroup(rows: Reading[], tagSources: Source[]) {
  const ids = new Set(tagSources.map((s) => s.id))
  return rows.filter((r) => ids.has(r.source.id))
}
