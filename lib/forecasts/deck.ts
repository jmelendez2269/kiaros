import { createHash } from 'node:crypto'
import { kind, oracleOnly, type Item, type Edge } from '../connections/model'
import { addDays } from '../reflections/periods'
import { perspective, tagsIn, type Span, type Source } from './compare'
import { discover, type SharedMemory } from './discover'
import type { Reading } from './perspectives'
import type { Preference } from '../connections/discoveries'
import { patternTitle } from '../insights/pattern-sky'

export type CardKind = 'story' | 'theme' | 'sky' | 'review' | 'upcoming' | 'overview' | 'memory' | 'related'
export type Mark = Preference & {
  forecast_date: string
  forecast_span: Span
  forecast_kind: CardKind
  forecast_picks: string[] | null
}
export type Card = {
  id: string
  type: CardKind
  tag?: string
  memory?: Item
  follow?: Item
  day?: string
  ids: string[]
  passages?: { text: string; ids: string[] }[]
}
export type Scope = { start: string; end: string; span: Span; today: string; picks: string[] }
export type Deck = Scope & {
  cards: Card[]
  topics: { name: string; count: number; months: number[] }[]
  related: Item[]
  marks: Mark[] | null
  focus?: string
}
export function groupPassages(sources: Source[], tag?: string) {
  const groups = new Map<string, { text: string; ids: string[] }>()
  for (const s of sources) {
    const value = tag ? perspective(s.note, tag, s.origin === 'import') : s.note
    const text =
      value
        .split('\n')
        .map((line) => line.replace(/^(?:#[\p{L}\p{N}_-]+\s*)+/u, '').trim())
        .find(Boolean) ?? ''
    const key = text ? text.normalize('NFC').replace(/\s+/g, ' ').toLowerCase() : s.id
    const group = groups.get(key) ?? { text: text.slice(0, 280) + (text.length > 280 ? '…' : ''), ids: [] }
    group.ids.push(s.id)
    groups.set(key, group)
  }
  return [...groups.values()]
}

export function buildDeck(
  scope: Scope,
  rows: Reading[],
  records: Item[],
  shared: SharedMemory[],
  items: Item[],
  edges: Edge[],
  oracle: boolean,
  skyDates: Set<string>,
  due: Set<string>,
) {
  const { start, end, span, today } = scope
  const within = (i: Item) => !!i.day && i.day >= start && i.day <= end && i.day <= today
  const visible = records.filter(within)
  const sources = rows.map((r) => r.source)
  const result = discover(rows, visible, shared, today)
  const cards: Card[] = []
  const topics = result.topics.slice(0, 8).map(([name, group]) => ({
    name,
    count: group.length,
    months:
      span === 'Year'
        ? Array.from({ length: 12 }, (_, i) => {
            const month = start.slice(0, 4) + '-' + String(i + 1).padStart(2, '0')
            return group.filter((s) => s.starts.slice(0, 7) <= month && s.ends.slice(0, 7) >= month).length
          })
        : [],
  }))
  const memory = result.memory
  const links = new Map<string, Set<string>>()
  for (const { a, b } of edges) {
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      if (!links.has(x)) links.set(x, new Set())
      links.get(x)!.add(y)
    }
  }
  const allowed = items.filter((i) => (oracle || !oracleOnly(i.key)) && (!i.day || i.day <= today))
  const lookup = new Map(allowed.map((i) => [i.key, i]))
  const adjacent = (key: string) => [...(links.get(key) ?? [])].flatMap((k) => lookup.get(k) ?? [])
  const chapterKeys = (key: string) =>
    adjacent(key)
      .filter((i) => i.detail === 'Chapter')
      .map((i) => i.key)
  function followOf(i: Item) {
    const chapters = chapterKeys(i.key)
    return visible
      .filter(
        (v) =>
          v.day! > i.day! &&
          v.day! <= addDays(i.day!, 7) &&
          kind(v.key) !== 'capture' &&
          (links.get(i.key)?.has(v.key) || chapterKeys(v.key).some((k) => chapters.includes(k))),
      )
      .sort(
        (a, b) =>
          a.day!.localeCompare(b.day!) ||
          Number(b.detail === 'Observation') - Number(a.detail === 'Observation'),
      )[0]
  }
  const follow = memory && followOf(memory)
  const connected = new Set(
    [...sources.map((s) => 'forecast:' + s.id), ...visible.map((i) => i.key)].flatMap((k) =>
      adjacent(k).map((i) => i.key),
    ),
  )
  const related = allowed
    .filter(
      (i) =>
        connected.has(i.key) &&
        (['topic', 'pattern'].includes(kind(i.key)) ||
          ['Question', 'Study', 'Chapter'].includes(i.detail ?? '') ||
          (oracle && i.detail === 'Constellation') ||
          (kind(i.key) === 'entry' && i.day && i.day < start)),
    )
    .map((i) => (kind(i.key) === 'pattern' ? { ...i, label: patternTitle(i.detail ?? '', i.label) } : i))
    .sort(
      (a, b) =>
        Number(b.detail === 'Study') - Number(a.detail === 'Study') ||
        (b.day ?? '').localeCompare(a.day ?? ''),
    )
  function push(card: Omit<Card, 'id'>) {
    const id = createHash('sha256')
      .update(
        JSON.stringify([
          'forecast-v1',
          start,
          span,
          [...scope.picks].sort(),
          card.type,
          card.tag,
          card.day,
          card.memory?.key,
        ]),
      )
      .digest('hex')
    cards.push({ ...card, id })
  }
  const dayItem =
    visible.find((i) => i.detail === 'Observation') ??
    visible.find((i) => i.detail === 'Milestone') ??
    visible.find((i) => kind(i.key) === 'entry')
  const seen = new Set<string>()
  if ((span === 'Month' || span === 'Year') && topics.length) push({ type: 'overview', ids: [] })
  if (span === 'Day' && dayItem) {
    const tag = [...tagsIn(dayItem.label, true)].find((t) => result.topics.some(([n]) => n === t))
    push({
      type: 'memory',
      memory: dayItem,
      tag,
      ids: rows.filter((r) => r.linked.some((i) => i.key === dayItem.key)).map((r) => r.source.id),
    })
  }
  if (memory && result.tag) {
    const pair = result.cards.map((c) => c.source)
    push({
      type: 'story',
      memory,
      follow,
      tag: result.tag,
      ids: pair.map((s) => s.id),
      passages: groupPassages(pair, result.tag),
    })
    seen.add(result.tag)
  }
  function topicCard(tag: string, group: Source[]) {
    if (seen.has(tag)) return
    seen.add(tag)
    push({ type: 'theme', tag, ids: group.map((s) => s.id), passages: groupPassages(group, tag).slice(0, 2) })
  }
  if (!result.topics.length && sources.length)
    push({ type: 'theme', ids: sources.map((s) => s.id), passages: groupPassages(sources).slice(0, 2) })
  const first = result.topics.find(([name]) => !seen.has(name))
  if (first) topicCard(...first)
  const day = memory?.day ?? dayItem?.day ?? (start <= today && today <= end ? today : start)
  if (skyDates.has(day)) push({ type: 'sky', day, memory: memory ?? dayItem, ids: [] })
  if (related.length) push({ type: 'related', ids: [] })
  const waiting = sources.filter((s) => due.has(s.id))
  if (waiting.length) push({ type: 'review', ids: waiting.map((s) => s.id) })
  const upcoming = sources
    .filter((s) => s.starts > today || (!s.reviewed_on && s.ends > today && s.cadence !== 'Year'))
    .sort((a, b) => a.ends.localeCompare(b.ends))
  if (upcoming.length) push({ type: 'upcoming', ids: upcoming.map((s) => s.id) })
  for (const [name, group] of result.topics.slice(0, 5)) topicCard(name, group)
  return { ...scope, cards, topics, related }
}
