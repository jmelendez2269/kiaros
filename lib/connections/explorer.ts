import { isForecast, kind, labels, adjacent, type Item, type Edge } from './model'
import { topicMatch, type Hints } from './hints'
import { compareSkies, type Sky } from './discoveries'
import { patternTitle } from '../insights/pattern-sky'
export const sourceName = (i: Item) => (kind(i.key) === 'moment' ? i.detail || 'Moment' : labels[kind(i.key)])
export function title(i: Item) {
  if (kind(i.key) === 'pattern') return patternTitle(i.detail ?? '', i.label)
  if (kind(i.key) === 'topic') {
    const raw = i.key.split(':').slice(2).join(':')
    if (i.detail === 'transit_aspect' && raw.split(':').length === 3) return patternTitle('aspect', raw)
    return i.label.replaceAll(':', ' ').replace(/^./, (v) => v.toUpperCase())
  }
  return i.label
}
export function discoveries(items: Item[], edges: Edge[], today: string) {
  const past = items.filter((i) => i.day && i.day <= today)
  const index = new Map(past.map((i) => [i.key, i]))
  const links = (i: Item) => adjacent(edges, i.key).flatMap((l) => index.get(l.key) ?? [])
  const candidates = past.filter((i) => ['entry', 'moment'].includes(kind(i.key)))
  const result: { item: Item; reason: string }[] = []
  for (const test of [
    (i: Item) => kind(i.key) === 'entry',
    (i: Item) => i.detail === 'Milestone',
    (i: Item) => i.detail === 'Chapter',
  ]) {
    for (const i of candidates.filter(test)) {
      const linked = links(i).filter((n) => !isForecast(n.key))
      if (!linked.length) continue
      const pattern = linked.find((n) => kind(n.key) === 'pattern')
      const reason = pattern
        ? 'Linked to your ' + title(pattern) + ' pattern'
        : i.detail === 'Chapter'
          ? 'Follow ' +
            linked.length +
            ' saved ' +
            (linked.length === 1 ? 'moment' : 'moments') +
            ' in this chapter'
          : (i.detail === 'Milestone' ? 'Revisit this milestone with ' : 'Revisit this journal entry with ') +
            linked.length +
            ' personal ' +
            (linked.length === 1 ? 'link' : 'links')
      result.push({ item: i, reason })
      break
    }
  }
  return result
}
export function suggestions(current: Item, others: Item[], hints?: Hints) {
  const words = (s: string) =>
    new Set(
      (s.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []).filter(
        (w) =>
          ![
            'what',
            'with',
            'this',
            'that',
            'your',
            'from',
            'have',
            'saved',
            'conversation',
            'entry',
            'journal',
            'workday',
            'when',
            'were',
            'into',
            'more',
            'about',
          ].includes(w),
      ),
    )
  const here = words(title(current))
  return others
    .flatMap((i) => {
      if (hints && (kind(i.key) === 'take' || kind(current.key) === 'take')) {
        const m = topicMatch(current, i, hints)
        return m ? [{ item: i, ...m }] : []
      }
      if (isForecast(i.key)) return []
      const overlap = [...words(title(i))].filter((w) => here.has(w))
      const same = !!i.day && i.day === current.day && kind(i.key) !== 'topic'
      if (!same && !overlap.length) return []
      return [
        {
          item: i,
          reason: [
            same ? 'Same date' : '',
            overlap.length ? 'Shared words · ' + overlap.slice(0, 3).join(', ') : '',
          ]
            .filter(Boolean)
            .join(' · '),
          score: Number(same) * 3 + overlap.length,
        },
      ]
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
}
export function selectSkies(reference: Sky, skies: Sky[]) {
  const days = new Set<string>()
  const ranked = compareSkies(reference, skies).filter((m) => {
    if (!m.transitCount || days.has(m.sky.entry_date)) return false
    days.add(m.sky.entry_date)
    return true
  })
  // Keep close dates available while reserving space for older observations.
  const chosen = [...ranked.slice(0, 3)]
  const gap = (day: string, other: string) => Math.round((Date.parse(day) - Date.parse(other)) / 86400000)
  for (const m of ranked.slice(3)) {
    if (chosen.length >= 8) break
    if (
      gap(reference.entry_date, m.sky.entry_date) >= 30 &&
      chosen.every((c) => Math.abs(gap(c.sky.entry_date, m.sky.entry_date)) >= 14)
    )
      chosen.push(m)
  }
  return [...new Set([...chosen, ...ranked])].slice(0, 8).map((m) => ({
    key: 'entry:' + m.sky.id,
    days: gap(reference.entry_date, m.sky.entry_date),
    aspects: [...new Set(m.sky.aspects)].filter((a) => reference.aspects.includes(a)),
  }))
}
export type TransitDetail = { aspect_key: string; orb: number; applying: boolean; journal_entry_id: string }
export type Preview = { text: string; mood: string | null }
