import type { Observation } from './model'
import { addDays } from '../reflections/periods'

export type SkyRule = {
  kind: 'house' | 'aspect' | 'shadow' | 'lunar_phase' | 'lunar_sign' | 'retrograde'
  planet: string
  aspect: string
  natal: string
  orb: number
  key: string
}

export type Buckets = Record<string, string>
export const week = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const seasons = ['Dec–Feb', 'Mar–May', 'Jun–Aug', 'Sep–Nov']

// A short gap can touch two windows. Only allocate a date once, to the closest window.
export function around(day: string, matches: Set<string>, width: number) {
  if (matches.has(day)) return 'During'
  for (let i = 1; i <= width; i++) {
    const before = matches.has(addDays(day, i))
    const after = matches.has(addDays(day, -i))
    if (before && after) return 'Between'
    if (before) return 'Before'
    if (after) return 'After'
  }
  return 'Outside'
}

// Wilson score interval for a single rate. Repeated observations may be correlated.
export function rate(rows: Observation[]) {
  const yes = rows.filter((o) => o.outcome === 'yes').length
  const known = rows.filter((o) => o.outcome !== 'unsure').length
  const unsure = rows.length - known
  if (!known) return { known, yes, unsure, percent: null, interval: '' }
  const z = 1.96,
    p = yes / known
  const center = yes + (z * z) / 2
  const radius = z * Math.sqrt(yes * (1 - p) + (z * z) / 4)
  const bound = (x: number) => Math.round((100 * x) / (known + z * z))
  return {
    known,
    yes,
    unsure,
    percent: Math.round(p * 100),
    interval: bound(center - radius) + '–' + bound(center + radius) + '%',
  }
}

export function transitStage(x: number, prior: number, target: number, angle: number, orb: number) {
  const error = (value: number) => Math.abs(Math.abs(((value - target + 540) % 360) - 180) - angle)
  const now = error(x)
  if (now > orb) return 'Outside orb'
  if (now < 1e-8) return 'Exact'
  return now < error(prior) ? 'Applying' : now > error(prior) ? 'Separating' : 'Unchanged'
}

// Unwrap the daily longitudes, then trace both sides of each backward pass
// through its station degrees. The caller supplies padding around the study.
export function shadowStages(longitudes: number[]) {
  const stage = longitudes.map(() => 'Direct')
  const x = [longitudes[0]]
  for (let i = 1; i < longitudes.length; i++) {
    x.push(x[i - 1] + ((longitudes[i] - longitudes[i - 1] + 540) % 360) - 180)
  }
  for (let i = 1; i < x.length; i++) {
    if (x[i] >= x[i - 1]) continue
    const start = i - 1
    while (i + 1 < x.length && x[i + 1] < x[i]) i++
    for (let j = start + 1; j <= i; j++) stage[j] = 'Retrograde'
    for (let j = start; j >= 0 && x[j] >= x[i] && stage[j] === 'Direct'; j--) stage[j] = 'Pre-shadow'
    for (let j = i + 1; j < x.length && x[j] <= x[start] && x[j] >= x[j - 1]; j++) stage[j] = 'Post-shadow'
  }
  return stage
}
