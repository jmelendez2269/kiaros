import { addDays } from '../reflections/periods'
import { checkInRhythms, type CheckInRow } from '../insights/check-in-rhythms'
import { patternTitle } from '../insights/pattern-sky'
import { hub, kind, type Item, type Edge } from './model'

export type Sky = {
  id: string
  entry_date: string
  lunar_phase: string | null
  lunar_sign: string | null
  aspects: string[]
}
export type Evidence = { day: string; label: string; reason?: string; href?: string }
export type Finding = {
  id: string
  comparison?: { phase: number; overall: number; days: number; total: number }
  anchorDay?: string
  personalRecord?: boolean
  compareHref?: string
  category: string
  title: string
  summary: string
  question: string
  evidence: Evidence[]
  href?: string
}
export type Preference = { discovery_id: string; choice: 'pin' | 'later' | 'hide'; revisit: string | null }
export function arrange(findings: Finding[], prefs: Preference[], today: string) {
  const byId = new Map(prefs.map((p) => [p.discovery_id, p]))
  const active: Finding[] = [],
    pinned: Finding[] = [],
    away: Finding[] = []
  for (const f of findings) {
    const p = byId.get(f.id)
    if (p?.choice === 'hide' || (p?.choice === 'later' && p.revisit && p.revisit > today)) away.push(f)
    else if (p?.choice === 'pin') pinned.push(f)
    else active.push(f)
  }
  return { visible: [...pinned, ...active], away }
}

// The same Moon alone is a weak match. Exact transit triplets outrank lunar-only matches.
export function compareSkies(reference: Sky, skies: Sky[]) {
  const keys = new Set(reference.aspects)
  return skies
    .flatMap((s) => {
      if (s.entry_date >= reference.entry_date) return []
      const aspects = [...new Set(s.aspects)].filter((a) => keys.has(a))
      const phase = !!s.lunar_phase && s.lunar_phase === reference.lunar_phase
      const sign = !!s.lunar_sign && s.lunar_sign === reference.lunar_sign
      if (!aspects.length && !(phase && sign)) return []
      const reasons = [
        ...aspects.map((a) => patternTitle('aspect', a)),
        ...(phase ? [s.lunar_phase + ' Moon'] : []),
        ...(sign ? ['Moon in ' + s.lunar_sign] : []),
      ]
      return [
        {
          sky: s,
          reasons,
          transitCount: aspects.length,
          score: aspects.length * 3 + Number(phase) + Number(sign),
        },
      ]
    })
    .sort((a, b) => b.score - a.score || b.sky.entry_date.localeCompare(a.sky.entry_date))
}

export function skyFinding(reference: Sky, skies: Sky[], titles = new Map<string, string>()): Finding | null {
  const prior = skies.filter((s) => s.entry_date < reference.entry_date)
  const days = new Set(prior.map((s) => s.entry_date))
  const aspects = reference.aspects.filter(
    (a) =>
      days.size < 10 ||
      new Set(prior.filter((s) => s.aspects.includes(a)).map((s) => s.entry_date)).size <= days.size / 5,
  )
  const dates = new Set<string>()
  const matches = compareSkies({ ...reference, aspects }, prior).filter(({ sky }) => {
    if (dates.has(sky.entry_date) || dates.size >= 3) return false
    dates.add(sky.entry_date)
    return true
  })
  if (!dates.size) return null
  return {
    id: 'sky:today',
    category: 'Today’s sky',
    title: 'You’ve written under a similar sky',
    summary: `${dates.size} earlier ${dates.size === 1 ? 'date' : 'dates'} with the same Moon phase and sign or a matching transit.`,
    question: 'What feels familiar today, and what has changed since then?',
    evidence: matches.map(({ sky, reasons }) => ({
      day: sky.entry_date,
      label: titles.get('entry:' + sky.id) || 'Journal entry',
      reason: reasons.join(' · '),
      href: '/journal?entry=' + sky.id,
    })),
  }
}

const display = (i: Item) => (kind(i.key) === 'pattern' ? patternTitle(i.detail ?? '', i.label) : i.label)
export function threads(items: Item[], edges: Edge[], today: string) {
  const index = new Map(items.filter((i) => i.day && i.day <= today).map((i) => [i.key, i]))
  const groups = new Map<string, Item[]>()
  for (const { a, b } of edges) {
    const left = index.get(a),
      right = index.get(b)
    if (!left || !right) continue
    for (const [one, other] of [
      [left, right],
      [right, left],
    ]) {
      if (!groups.has(one.key)) groups.set(one.key, [])
      groups.get(one.key)!.push(other)
    }
  }
  const findings: Finding[] = []
  for (const [key, neighbors] of groups) {
    const anchor = index.get(key)!
    const forecasts = neighbors.filter((i) => kind(i.key) === 'forecast')
    const repeated = neighbors.filter((i) => ['entry', 'capture', 'moment'].includes(kind(i.key)))
    const dates = new Set(repeated.map((i) => i.day))
    if (kind(key) === 'forecast') continue
    for (const shared of [false, true]) {
      if (shared ? forecasts.length < 2 : dates.size < 3) continue
      const relevant = shared ? forecasts : repeated
      findings.push({
        id: (shared ? 'videos:' : 'thread:') + key,
        category: shared ? 'Forecast connections' : 'Recurring thread',
        title: display(anchor),
        personalRecord: ['entry', 'moment'].includes(kind(key)),
        anchorDay: anchor.day!,
        summary: shared
          ? `${forecasts.length} forecasts linked to this memory.`
          : `You connected memories from ${dates.size} different days.`,
        question: shared
          ? 'Where did the forecasts differ? Which parts matched your own experience?'
          : 'What changed between the earliest and latest records?',
        href: hub(key),
        evidence: relevant
          .map((i) => ({
            day: i.day!,
            label: display(i),
            href: shared
              ? '/forecasts?open=' + i.key.slice('forecast:'.length)
              : kind(i.key) === 'entry'
                ? '/journal?entry=' + i.key.slice(6)
                : hub(i.key),
          }))
          .sort((a, b) => b.day.localeCompare(a.day)),
      })
    }
  }
  for (const i of index.values()) {
    if (
      kind(i.key) === 'moment' &&
      i.detail === 'Question' &&
      i.day! <= addDays(today, -14) &&
      !groups.has(i.key)
    ) {
      findings.push({
        id: 'question:' + i.key,
        category: 'An open question',
        title: i.label,
        summary:
          'You saved this question at least two weeks ago. No linked records dated through today are visible here.',
        question: 'How would you answer it today?',
        href: hub(i.key),
        evidence: [{ day: i.day!, label: 'Original question', href: hub(i.key) }],
      })
    }
  }
  return findings.sort((a, b) => b.evidence[0].day.localeCompare(a.evidence[0].day))
}

export function energyFindings(logs: CheckInRow[], today: string) {
  const valid = logs.filter(
    (r) => r.log_date <= today && r.energy_level !== null && r.energy_level >= 1 && r.energy_level <= 5,
  )
  const mean = (rows: CheckInRow[]) =>
    (rows.reduce((n, r) => n + r.energy_level!, 0) / rows.length).toFixed(1)
  return checkInRhythms(valid).phases.flatMap((p) => {
    if (!p.energy) return []
    const phase = valid.filter((r) => r.lunar_phase === p.phase)
    const days = phase.map((r) => r.log_date).sort()
    if (days.at(-1)! < addDays(days[0], 21) || valid.length - phase.length < 4) return []
    return [
      {
        id: 'energy:' + p.phase,
        category: 'Check-in comparison',
        comparison: {
          phase: Number(mean(phase)),
          overall: Number(mean(valid)),
          days: phase.length,
          total: valid.length,
        },
        title: `Energy under the ${p.phase} Moon`,
        summary: `You recorded ${mean(phase)}/5 on ${phase.length} dates in this phase. Your average across all ${valid.length} recorded dates was ${mean(valid)}/5, including these dates.`,
        question: 'What else was happening on the higher and lower days?',
        evidence: phase.map((r) => ({
          day: r.log_date,
          label: 'Energy ' + r.energy_level + '/5' + (r.mood_tag ? ' · ' + r.mood_tag : ''),
        })),
      },
    ]
  })
}
