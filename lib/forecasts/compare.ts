import { isForecast, adjacent, kind, oracleOnly, type Item, type Edge } from '../connections/model'
import { coverage, periods, type Bookmark } from './model'
import { addDays } from '../reflections/periods'

export type Source = Omit<Bookmark, 'forecast_links' | 'watched' | 'revisit'>
export type Window = Pick<Source, 'id' | 'starts' | 'ends' | 'title' | 'astrologer' | 'cadence'>
export const compareHref = (date: string, span: Span = 'Day') =>
  '/forecasts/compare?day=' + date + (span === 'Day' ? '' : '&span=' + span)
export const bookmarkHref = (source: Window) =>
  compareHref(source.starts, source.cadence) +
  (source.cadence === 'Week' && monday(source.starts) !== source.starts ? '&rolling=1' : '') +
  '#forecast-' +
  source.id
export const covers = (s: Window, date: string) => s.starts <= date && date <= s.ends
export const spans = ['Day', ...periods] as const
export type Span = (typeof spans)[number]
export function compareRange(day: string, span: Span) {
  return span === 'Day' ? { starts: day, ends: day } : coverage(day, span)!
}
export function stepPeriod(day: string, span: Span, direction: 1 | -1) {
  if (span === 'Week') return addDays(day, 7 * direction)
  const { starts, ends } = compareRange(day, span)
  const target = direction === 1 ? addDays(ends, 1) : addDays(starts, -1)
  return compareRange(target, span).starts
}
export function periodCells(day: string, span: Span, library: Window[]) {
  const { starts, ends } = compareRange(day, span)
  const cells: { date: string; count: number }[] = []
  if (span === 'Year') {
    for (let month = 1; month <= 12; month++) {
      const date = day.slice(0, 4) + '-' + String(month).padStart(2, '0') + '-01'
      const end = compareRange(date, 'Month').ends
      cells.push({ date, count: library.filter((s) => s.starts <= end && s.ends >= date).length })
    }
  } else {
    const first = span === 'Day' ? addDays(day, -3) : starts
    const last = span === 'Day' ? addDays(day, 3) : ends
    for (let date = first; date <= last; date = addDays(date, 1)) {
      if (date >= '1900-01-01' && date <= '2100-12-31')
        cells.push({ date, count: library.filter((s) => covers(s, date)).length })
    }
  }
  return cells
}
export const monday = (date: string) => addDays(date, -((new Date(date + 'T12:00Z').getUTCDay() + 6) % 7))
const topics: Record<string, RegExp> = {
  work: /\b(work|career|jobs?|employment|business|clients?|contracts?|professional)\b/i,
  creativity: /\b(art|creative|creativity|studio|artistic|writing|painting)\b/i,
  boundaries: /\b(boundar(?:y|ies)|limits|say no|saying no|protect your time)\b/i,
  relationships: /\b(relationships?|partnerships?|marriage|love|dating)\b/i,
  money: /\b(money|budgets?|financial|finances|income|salary)\b/i,
  home: /\b(home|family|household|relocation)\b/i,
  rest: /\b(rest|sleep|recovery|downtime)\b/i,
  communication: /\b(communication|conversation|negotiations?|discussions?)\b/i,
  travel: /\b(travel|journeys?|trips?)\b/i,
}
export function tagsIn(note: string, imported = false) {
  const tags = new Set(
    Array.from(note.normalize('NFC').matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu), (m) => m[1].toLowerCase()),
  )
  if (imported) for (const [tag, re] of Object.entries(topics)) if (re.test(note)) tags.add(tag)
  return tags
}
export function perspective(note: string, tag: string, imported = false) {
  return note
    .split(imported ? /\n|(?<=[.!?])\s+/ : /\n/)
    .filter((line) => tagsIn(line, imported).has(tag))
    .join('\n')
    .trim()
}
const ignore = new Set(
  'about after again against before between could every first forecast forecasts friday january february march april may june july august september october november december monday tuesday wednesday thursday saturday sunday from have into journal lunar might month monthly moon more next other over past retrograde should some still than that their them then there these they this those time today tomorrow transit very week weekly were what when where which while will with would year yearly your yourself'.split(
    ' ',
  ),
)
const wordsOf = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
function keywords(text: string) {
  return new Set(
    wordsOf(text)
      .split(' ')
      .filter((word) => word.length >= 4 && !ignore.has(word) && /\p{L}/u.test(word)),
  )
}

// Date overlap alone is never a reason. Only inspect titles, saved forecast text
// and the visible graph. Never use private reviews or infer a prediction.
function rankSuggestions(
  source: Source,
  candidates: Item[],
  linked: Item[],
  neighbors: Map<string, Set<string>>,
) {
  const explicit = tagsIn(source.note)
  const detected = tagsIn(source.note, source.origin === 'import')
  const title = keywords(source.title)
  const body = keywords(source.note)
  const patterns = linked.filter((i) => kind(i.key) === 'pattern')
  const anchors = linked.filter((i) => kind(i.key) !== 'pattern')
  const linkedDays = new Set(
    anchors.filter((i) => ['entry', 'moment', 'capture'].includes(kind(i.key))).map((i) => i.day),
  )

  return candidates
    .flatMap((item) => {
      const reasons: string[] = []
      let score = 0
      const connections = neighbors.get(item.key)
      const pattern = patterns.find((i) => connections?.has(i.key))
      const anchor = anchors.find((i) => connections?.has(i.key))
      if (pattern) {
        score += 12
        const name =
          pattern.detail === 'lunar_sign' && !pattern.label.startsWith('Moon in ')
            ? 'Moon in ' + pattern.label
            : pattern.label
        reasons.push('Shared chart pattern · ' + name)
      }
      if (anchor) {
        score += 8
        reasons.push('Both linked to “' + anchor.label + '”')
      }
      const text = ' ' + wordsOf(item.label) + ' '
      const tag = [...detected].find((t) => {
        const phrase = wordsOf(t)
        return phrase && text.includes(' ' + phrase + ' ')
      })
      const words = [...keywords(item.label)]
      const exact = words.filter((w) => title.has(w))
      const matches = words.filter((w) => title.has(w) || body.has(w))
      if (tag) {
        score += explicit.has(tag) ? 6 : 4
        reasons.push(
          (explicit.has(tag) ? '#' + tag : 'Forecast theme “' + tag + '”') +
            ' matches this ' +
            (kind(item.key) === 'topic' ? 'Mind Map topic' : 'record title'),
        )
      }
      if (matches.length >= 2 || exact.some((w) => w.length >= 8)) {
        score += Math.min(4, matches.length + exact.length)
        if (!tag || matches.length > 1) reasons.push('Shared words · ' + matches.slice(0, 3).join(', '))
      }
      if (!score) return []
      if (kind(item.key) !== 'topic' && item.day && linkedDays.has(item.day)) {
        score += 2
        reasons.push('Same day as a linked memory')
      }
      return [{ item, score, reason: reasons.slice(0, 3).join(' · ') }]
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(({ item, reason }) => ({ item, reason }))
}

// Uploaded text also uses literal topic keywords. No inferred agreement.
export function themes(sources: Source[]) {
  const tags = new Map<string, Source[]>()
  for (const source of sources) {
    for (const tag of tagsIn(source.note, source.origin === 'import'))
      tags.set(tag, [...(tags.get(tag) ?? []), source])
  }
  return [...tags].filter(([, rows]) => rows.length > 1).sort((a, b) => b[1].length - a[1].length)
}

export function compareDay(
  day: string,
  today: string,
  sources: Source[],
  items: Item[],
  edges: Edge[],
  oracle: boolean,
  span: Span = 'Day',
  selected?: string | string[],
) {
  const range = compareRange(day, span)
  const available = sources
    .filter((s) => s.starts <= range.ends && s.ends >= range.starts)
    .sort((a, b) => periods.indexOf(a.cadence) - periods.indexOf(b.cadence))
  const picks = new Set(Array.isArray(selected) ? selected : selected ? [selected] : [])
  const active = picks.size ? available.filter((s) => picks.has(s.id)) : available
  const visible = items.filter((i) => !isForecast(i.key) && (oracle || !oracleOnly(i.key)))
  const records = visible
    .filter(
      (i) =>
        i.day !== null &&
        i.day >= range.starts &&
        i.day <= range.ends &&
        i.day <= today &&
        ['entry', 'moment', 'capture'].includes(kind(i.key)) &&
        !['Study', 'Constellation', 'Question', 'Chapter'].includes(i.detail ?? ''),
    )
    .sort((a, b) => b.day!.localeCompare(a.day!))
  const neighbors = new Map(visible.map((i) => [i.key, new Set<string>()]))
  for (const { a, b } of edges) {
    if (!neighbors.has(a) || !neighbors.has(b)) continue
    neighbors.get(a)!.add(b)
    neighbors.get(b)!.add(a)
  }
  const cards = active.map((source) => {
    const links = adjacent(edges, 'forecast:' + source.id)
    const targets = new Set(links.map((l) => l.key))
    const choices = records.filter((i) => !targets.has(i.key) && i.day && covers(source, i.day))
    const linked = visible.filter((i) => targets.has(i.key))
    const suggestions = rankSuggestions(
      source,
      [...choices, ...visible.filter((i) => kind(i.key) === 'topic' && !targets.has(i.key))],
      linked.filter((i) => !i.day || i.day <= today),
      neighbors,
    )
    return {
      source,
      suggestions,
      linked,
      choices,
    }
  })
  const shared = visible.flatMap((item) => {
    const by = cards.filter((c) => c.linked.includes(item)).map((c) => c.source)
    return by.length > 1 ? [{ item, by }] : []
  })
  return { cards, records, shared, tags: themes(active), available, picks }
}
