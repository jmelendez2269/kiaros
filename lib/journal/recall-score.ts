/** Ranks journal entries for a question by words, dates, life areas and returning skies. Pure. */
import { wordsOf, type Asked, type Window } from '../context/question'
import type { Theme } from '../insights/pattern-explorer'
import { tagThemes } from '../insights/shared-themes'
import { addDays } from '../period-review/periods'

export type Candidate = { id: string; entry_date: string; title: string | null; body: string; themes: Theme[]; pinned?: boolean }
export type SkyEcho = { label: string; matches: (day: string) => boolean; strong: boolean }
export type Ranked = Candidate & { score: number; why: string[] }

const shiftYear = (d: string, n: number) => {
  const next = +d.slice(0, 4) + n + d.slice(4)
  return next.endsWith('-02-29') ? next.slice(0, 8) + '28' : next
}

/** The dates to look in: the asked window, or the same season in earlier years when it lies ahead. */
export function recallWindows(w: Window | null, today: string): { from: string; to: string; earlier: boolean }[] {
  if (!w) return []
  if (w.from <= today) return [{ from: w.from, to: w.to < today ? w.to : today, earlier: false }]
  const out = []
  for (let n = -1; n >= -3; n--) {
    const from = shiftYear(w.from, n), to = shiftYear(w.to, n)
    if (from <= today && out.length < 2) out.push({ from, to, earlier: true })
  }
  return out
}

/** Life areas the question names, with the words that identify them in an entry. */
export function askedAreas(a: Asked, areas: { name: string; goals?: string[] }[]) {
  const text = a.text.toLowerCase()
  return areas.map((area) => ({ name: area.name, words: wordsOf(area.name), themes: tagThemes(area.name), goals: wordsOf((area.goals ?? []).join(' ')) }))
    .filter((area) => text.includes(area.name.toLowerCase()) || area.words.some((w) => a.words.includes(w)) || area.goals.filter((w) => a.words.includes(w)).length >= 2)
}

export function rankMemories(input: {
  candidates: Candidate[]; asked: Asked; today: string
  /** Ids from the full-text search, best first. */
  matched: string[]
  areas?: { name: string; goals?: string[] }[]
  skies?: SkyEcho[]
  themes?: Theme[]
}, max = 5): Ranked[] {
  const { asked, today, matched } = input
  const windows = recallWindows(asked.window, today)
  const areas = askedAreas(asked, input.areas ?? [])
  const themes = [...new Set([...asked.themes, ...(input.themes ?? []), ...areas.flatMap((a) => a.themes)])]
  const ranked = input.candidates.map((c): Ranked => {
    const why: string[] = []
    let score = 0
    const rank = matched.indexOf(c.id)
    if (rank >= 0) score += 4 - rank * 0.3
    const w = windows.find((x) => c.entry_date >= x.from && c.entry_date <= x.to)
    if (w) { score += w.earlier ? 2.5 : 5; why.push(w.earlier ? 'same time in an earlier year' : `written in ${asked.window!.label}`) }
    else if (windows.length && !windows[0].earlier) score -= 2
    const text = `${c.title ?? ''} ${c.body}`.toLowerCase()
    const area = areas.find((x) => text.includes(x.name.toLowerCase()) || x.words.some((word) => text.includes(word)))
    const theme = c.themes.find((t) => themes.includes(t))
    if (area) { score += 3; why.push(`about ${area.name}`) }
    else if (theme) { score += 2.5; why.push(`about ${theme.toLowerCase()}`) }
    const sky = c.entry_date < addDays(today, -3) ? input.skies?.find((s) => s.matches(c.entry_date)) : undefined
    if (sky) { score += sky.strong ? 4 : 1; if (sky.strong || score >= 3) why.push(`also during ${sky.label}`) }
    if (score > 0 && c.pinned) score += 0.5
    return { ...c, score, why }
  }).filter((r) => r.score >= 2.5).sort((a, b) => b.score - a.score || b.entry_date.localeCompare(a.entry_date))
  // One entry a day first, so a single busy day doesn't fill the answer.
  const days = new Set<string>()
  const spread = ranked.filter((r) => !days.has(r.entry_date) && days.add(r.entry_date))
  return [...spread, ...ranked.filter((r) => !spread.includes(r))].slice(0, max)
}

/** The stretch of an entry around the first word the question used. */
export function excerpt(body: string, words: string[], n = 420) {
  const t = body.replace(/\s+/g, ' ').trim()
  if (t.length <= n) return t
  const low = t.toLowerCase()
  const hits = words.map((w) => low.indexOf(w)).filter((i) => i >= 0)
  const start = Math.max(0, Math.min(t.length - n, (hits.length ? Math.min(...hits) : 0) - 80))
  return (start ? '…' : '') + t.slice(start, start + n).trim() + (start + n < t.length ? '…' : '')
}
