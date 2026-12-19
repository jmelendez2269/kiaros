import type { Transit } from '../../types/blueprint'
import { getDailyLongitudesForDate } from '../ephemeris/astronomia-adapter'
import { angularSep, ASPECTS } from '../ephemeris/transit-calculator'
import { buildAspectKey } from '../journal/intelligence'

type Stamp = {
  aspect_key: string
  entry_date: string
  journal_entry_id: string
  natal_longitude: number | null
}

// A gap in writing isn't evidence of a gap in the transit. Sample backwards
// from today, sharing calculations across all candidates. A missed break
// suppresses the card rather than calling a continuous transit a return.
export function returningSky(
  hits: Transit[],
  stamps: Stamp[],
  positions = getDailyLongitudesForDate,
) {
  const byKey = new Map(hits.map(hit => [buildAspectKey(hit), hit]))
  const cache = new Map<string, ReturnType<typeof positions>>()
  const candidates = stamps.flatMap(stamp => {
    const hit = byKey.get(stamp.aspect_key)
    if (!hit || stamp.entry_date >= hit.date || stamp.natal_longitude == null ||
        angularSep(stamp.natal_longitude, hit.natalLongitude) > 0.001) return []
    return [{ hit, stamp }]
  }).sort((a, b) => b.stamp.entry_date.localeCompare(a.stamp.entry_date) || a.hit.orb - b.hit.orb)

  return candidates.find(({ hit, stamp }) => {
    const def = ASPECTS.find(a => a.type === hit.aspect)
    if (!def) return false
    for (const offset of [1, 2, 4, 7, 14, 21, 30, 45, 60, 90, 120, 180, 270, 365, 540, 730, 1095]) {
      const date = new Date(Date.parse(hit.date) - offset * 86400000).toISOString().slice(0, 10)
      if (date <= stamp.entry_date) break
      const sky = cache.get(date) ?? positions(date)
      cache.set(date, sky)
      const lon = sky[hit.planet.toLowerCase() as Lowercase<Transit['planet']>]
      if (Math.abs(angularSep(lon, hit.natalLongitude) - def.angle) > def.orb) return true
    }
    return false
  })
}
