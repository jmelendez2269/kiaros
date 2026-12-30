/** Reads the dates, life themes and sky a question to Stelloquy mentions. Pure. */
import type { Theme } from '../insights/pattern-explorer'
import { tagAspect, tagThemes } from '../insights/shared-themes'
import { addDays, lastDayOfMonth } from '../period-review/periods'
import { options, planets, validCondition, type Condition } from '../studies/model'

export type Window = { from: string; to: string; label: string }
export type Asked = {
  text: string
  window: Window | null
  themes: Theme[]
  words: string[]
  sky: Condition[]
  /** Asks about an earlier time the same sky came round. */
  returning: boolean
  wants: { forecasts: boolean; studies: boolean; connections: boolean; reviews: boolean }
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const SEASONS: Record<string, number> = { spring: 3, summer: 6, autumn: 9, fall: 9, winter: 12 }
const STOP = new Set('about after again also anything around been before being could does doing from have help into just know last like make more much next over really should some something tell than that their them then there these they thing things this those through time today want what when where which while will with would your mine myself attention notice noticing happened happening feels feel feeling kairos stelloquy forecast forecasts year month week spring summer autumn fall winter'.split(' '))

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10)
const months = (y: number, m: number, n: number, label: string): Window => {
  const from = iso(y, m, 1), last = iso(y, m + n - 1, 1)
  return { from, to: iso(+last.slice(0, 4), +last.slice(5, 7), lastDayOfMonth(+last.slice(0, 4), +last.slice(5, 7))), label }
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function windowOf(question: string, today: string): Window | null {
  const q = question.toLowerCase()
  const y = +today.slice(0, 4), m = +today.slice(5, 7)
  const past = /\b(was|were|did|happened|felt|wrote|last|previous|ago)\b/.test(q)
  const named = q.match(/\b(20[2-9]\d)\b/)
  const year = named ? +named[1] : /\bnext year\b/.test(q) ? y + 1 : /\blast year\b/.test(q) ? y - 1 : null
  // Without a year, look back for past-tense questions and ahead otherwise.
  const pick = (start: number, n = 1) => {
    if (year) return year
    if (/\bnext\b/.test(q) && !past) return start > m ? y : y + 1
    if (past) return start <= m ? y : y - 1
    return start + n - 1 >= m ? y : y + 1
  }

  const exact = q.match(/\b(20[2-9]\d)-(0[1-9]|1[0-2])-([0-2]\d|3[01])\b/g)
  if (exact) { const s = [...exact].sort(); return { from: s[0], to: s[s.length - 1], label: s[0] } }

  const found = MONTHS.map((name, i) => {
    // "may" is usually a verb.
    const re = name === 'may' ? /\b(?:in|during|of|for|last|next|this|early|late|mid)[ -]may\b|\bmay (?:20\d\d|\d{1,2})\b/ : new RegExp(`\\b${name}\\b`)
    const hit = q.match(re)
    return hit ? { i: i + 1, at: hit.index! } : null
  }).filter((x) => x !== null).sort((a, b) => a.at - b.at)
  if (found.length) {
    const a = found[0].i, b = found[found.length - 1].i, yy = pick(a)
    const n = ((b - a + 12) % 12) + 1
    return months(yy, a, n, `${cap(MONTHS[a - 1])}${n > 1 ? ' to ' + cap(MONTHS[b - 1]) : ''} ${yy}`)
  }
  const season = q.match(/\b(spring|summer|autumn|winter)\b|\b(?:this|last|next|in|during|the) (fall)\b|\b(fall) (?:of )?20\d\d\b/)
  if (season) {
    const name = season[1] ?? 'fall', start = SEASONS[name]
    const yy = name === 'winter' && !year && m <= 2 ? y - 1 : pick(start, 3)
    return months(yy, start, 3, `${cap(name)} ${yy}`)
  }
  const quarter = q.match(/\bq([1-4])\b/)
  if (quarter) { const start = +quarter[1] * 3 - 2, yy = pick(start, 3); return months(yy, start, 3, `Q${quarter[1]} ${yy}`) }

  const rel = q.match(/\b(this|last|next|past|previous|coming) (week|month|quarter|year)\b/)
  if (rel) {
    const step = rel[1] === 'this' ? 0 : rel[1] === 'next' || rel[1] === 'coming' ? 1 : -1
    const label = cap(rel[0])
    if (rel[2] === 'week') return { from: addDays(today, step * 7), to: addDays(today, step * 7 + 6), label }
    if (rel[2] === 'month') return months(y, m + step, 1, label)
    if (rel[2] === 'quarter') return months(y, Math.floor((m - 1) / 3) * 3 + 1 + step * 3, 3, label)
    return months(y + step, 1, 12, String(y + step))
  }
  if (/\byesterday\b/.test(q)) return { from: addDays(today, -1), to: addDays(today, -1), label: 'Yesterday' }
  if (/\btomorrow\b/.test(q)) return { from: addDays(today, 1), to: addDays(today, 1), label: 'Tomorrow' }
  return year ? months(year, 1, 12, String(year)) : null
}

export const wordsOf = (text: string) =>
  [...new Set(text.toLowerCase().split(/[^a-z']+/).map((w) => w.replace(/'s$/, '')).filter((w) => w.length > 3 && !STOP.has(w) && !MONTHS.includes(w)))]

function skyOf(q: string): Condition[] {
  const out: Condition[] = []
  const add = (condition_type: Condition['condition_type'], condition_key: string) => { if (validCondition(condition_type, condition_key)) out.push({ condition_type, condition_key }) }
  const phase = [...options.lunar_phase].sort((a, b) => b.length - a.length).find((p) => new RegExp(`\\b${p}( moon)?\\b`, 'i').test(q) && (p.includes(' ') || new RegExp(`\\b${p} moons?\\b`, 'i').test(q)))
  if (phase) add('lunar_phase', phase)
  const sign = options.lunar_sign.find((s) => new RegExp(`\\b(moon (is |was )?in ${s}|${s} moons?)\\b`, 'i').test(q))
  if (sign) add('lunar_sign', sign)
  for (const p of planets) if (new RegExp(`\\b${p}( is| was| goes| turns| went)? retrograde\\b|\\bretrograde ${p}\\b`, 'i').test(q)) add('retrograde', p)
  const aspect = tagAspect(q.replace(/\b(squares|trines|sextiles)\b/gi, (w) => w.slice(0, -1)))
  if (aspect) add('aspect', aspect)
  return out
}

export function readQuestion(text: string, today: string): Asked {
  const q = text.slice(0, 2000)
  return {
    text: q,
    window: windowOf(q, today),
    themes: tagThemes(q.replace(/\bconnect(ion|ions|ed)\b/gi, '')).filter((t) => t !== 'Emotions' || /\b(emotion|mood|anxi|grief|fear|sad|confiden|self-doubt)/i.test(q)),
    words: wordsOf(q),
    sky: skyOf(q),
    returning: /\b(last time|previous time|came (a)?round|comes? (a)?round|before under|same sky|this sky|returns?|again)\b/i.test(q),
    wants: {
      forecasts: /\b(forecasts?|astrologers?|horoscopes?|predictions?|readings?|videos?)\b/i.test(q),
      studies: /\b(self[- ]discovery|stud(y|ies)|my questions?|discover(y|ies)|i'?m following|tracking|noticing)\b/i.test(q),
      connections: /\b(connect(ion|ions|ed)?|linked|threads?)\b/i.test(q),
      reviews: /\b(reviews?|look(ing)? back|reflect(ion)?s?|what changed|how (did|was|has))\b/i.test(q),
    },
  }
}
