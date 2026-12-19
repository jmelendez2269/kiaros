import { kind, hub, type Item } from '../connections/model'
import { tagsIn, perspective, type Source } from './compare'
import type { Reading } from './perspectives'

export function destination(i: Item) {
  const id = encodeURIComponent(i.key.slice(i.key.indexOf(':') + 1))
  if (kind(i.key) === 'topic') return '/insights/mind-map?topic=' + id
  if (kind(i.key) === 'pattern') return '/insights/map#pattern-' + id
  if (kind(i.key) === 'entry') return '/journal?entry=' + id
  if (i.detail === 'Study') return '/insights/research?study=' + id
  if (i.detail === 'Constellation') return '/insights/mind-map?collection=' + encodeURIComponent(i.key)
  return hub(i.key)
}

export function comparisonDetails(rows: Reading[], today: string) {
  const counts = new Map<string, number>()
  const records = new Map<string, { item: Item; ids: Set<string> }>()
  for (const { source, linked } of rows) {
    for (const t of tagsIn(source.note, source.origin === 'import')) counts.set(t, (counts.get(t) ?? 0) + 1)
    for (const item of linked) {
      if (item.day && item.day > today) continue
      const record = records.get(item.key) ?? { item, ids: new Set<string>() }
      record.ids.add(source.id)
      records.set(item.key, record)
    }
  }
  const topics = [...counts].sort((a, b) => b[1] - a[1])
  const links = [...records.values()].sort(
    (a, b) => b.ids.size - a.ids.size || (b.item.day ?? '').localeCompare(a.item.day ?? ''),
  )
  const memory = (i: Item) =>
    !!i.day &&
    (['entry', 'capture'].includes(kind(i.key)) ||
      (kind(i.key) === 'moment' &&
        !['Study', 'Question', 'Constellation', 'Chapter'].includes(i.detail ?? '')))
  return {
    topics,
    memories: links.filter((l) => memory(l.item)),
    related: links.filter((l) => !memory(l.item)),
  }
}

export function passage(source: Source, tag: string) {
  const text = tag ? perspective(source.note, tag, source.origin === 'import') : source.note
  const line = text
    .split('\n')
    .map((t) => t.replace(/^(?:#[\p{L}\p{N}_-]+\s*)+/u, '').trim())
    .find(Boolean)
  if (!line) return ''
  return line.length > 300 ? line.slice(0, 300) + '…' : line
}
