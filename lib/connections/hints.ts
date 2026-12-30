/** Suggested links between forecast topics and the member's own records. Pure. */
import type { Theme } from '../insights/pattern-explorer'
import { knownThemes, tagThemes } from '../insights/shared-themes'
import { isForecast, kind, type Item } from './model'

/** What is known about an item beyond its label. `sky` is "type|key". */
export type Hint = { themes?: Theme[]; sky?: string; end?: string }
export type Hints = Record<string, Hint>

function hintOf(i: Item, hints: Hints): Hint {
  const h = hints[i.key] ?? {}
  const k = kind(i.key)
  if (k === 'pattern') return { sky: i.detail + '|' + i.label, ...h }
  if (k === 'topic') return { themes: i.detail === 'theme' ? tagThemes(i.key.slice(12)) : [], sky: i.detail === 'transit_aspect' ? 'aspect|' + i.key.slice(21) : undefined, ...h }
  if (k === 'take') return { themes: knownThemes([i.detail]), ...h }
  return { themes: tagThemes(i.label), ...h }
}

export function topicMatch(current: Item, other: Item, hints: Hints): { reason: string; score: number } | null {
  const [take, mine] = kind(current.key) === 'take' ? [current, other] : kind(other.key) === 'take' ? [other, current] : []
  if (!take || !mine || isForecast(mine.key) || mine.detail === 'Constellation' || kind(mine.key) === 'capture') return null
  const t = hintOf(take, hints), m = hintOf(mine, hints)
  const sameSky = !!t.sky && t.sky === m.sky
  const theme = t.themes?.find((x) => m.themes?.includes(x))
  const during = !!mine.day && !!take.day && ['entry', 'moment'].includes(kind(mine.key)) && mine.detail !== 'Study' &&
    mine.day >= take.day && mine.day <= (t.end ?? take.day)
  if (!sameSky && !theme && !during) return null
  // A shared theme alone is broad; keep it for records within about a year.
  const gap = mine.day && take.day ? Math.abs(Date.parse(mine.day) - Date.parse(take.day)) / 864e5 : 0
  if (!sameSky && !during && gap > 400) return null
  return {
    reason: [sameSky && 'Same sky event', during && 'During this topic’s dates', theme && 'Shared theme · ' + theme].filter(Boolean).join(' · '),
    score: (sameSky ? 5 : 0) + (during ? 3 : 0) + (theme ? 1.5 : 0) - Math.min(gap, 400) / 1000,
  }
}
