import {
  getDailyLongitudesForDate,
  lonToSign,
  getLunarPhaseLabel,
  type DailyPlanetLongitudes,
} from '../ephemeris/astronomia-adapter'
import { ASPECTS, angularSep } from '../ephemeris/transit-calculator'
import { humanizeLunarPhase } from '../journal/intelligence'
import { addDays } from '../reflections/periods'
import { type Condition, validCondition } from './model'

// Only public sky coordinates are shared between requests.
const cache = new Map<string, DailyPlanetLongitudes>()
function positions(day: string) {
  const hit = cache.get(day)
  if (hit) return hit
  const sky = getDailyLongitudesForDate(day)
  if (cache.size >= 800) cache.delete(cache.keys().next().value!)
  cache.set(day, sky)
  return sky
}

// Use the same noon UTC snapshots, aspect orbs and retrograde threshold as the planner.
export function conditionFor(study: Condition & { natal_degrees?: number | null }) {
  const { condition_type: type, condition_key: key } = study
  if (!validCondition(type, key)) throw Error('Unknown sky condition')
  const [planet, aspect] = key.split(':')
  const body = planet.toLowerCase() as keyof DailyPlanetLongitudes
  const rule = ASPECTS.find((a) => a.type === aspect)
  const natal = study.natal_degrees
  return (day: string) => {
    const sky = positions(day)
    if (type === 'lunar_sign') return lonToSign(sky.moon) === key
    if (type === 'lunar_phase') return humanizeLunarPhase(getLunarPhaseLabel(sky.sun, sky.moon)) === key
    if (type === 'retrograde') {
      const motion = sky[body] - positions(addDays(day, -1))[body]
      return (motion > 180 ? motion - 360 : motion < -180 ? motion + 360 : motion) < -0.01
    }
    if (!rule || natal == null || !Number.isFinite(natal)) throw Error('Chart unavailable')
    return Math.abs(angularSep(sky[body], natal) - rule.angle) <= rule.orb
  }
}
