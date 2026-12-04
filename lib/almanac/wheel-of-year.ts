/**
 * wheel-of-year.ts
 *
 * The eight sabbats for a calendar year, hemisphere-aware.
 *
 * Decisions (docs/planning/sky-timing-almanac-plan.md):
 *   3. Solstices and equinoxes are astronomical: the instant the Sun reaches
 *      0° Aries / Cancer / Libra / Capricorn. Cross-quarter days use fixed dates
 *      (Feb 1, May 1, Aug 1, Oct 31).
 *   4. Hemisphere comes from the Planner's current-location latitude (a manual
 *      override can come later). Southern Hemisphere names are shifted half a
 *      year, so Yule falls in June and Litha in December.
 */

import { getSunLongitude, msToJDE, normalizeDeg } from '../ephemeris/astronomia-adapter.ts'

export type Hemisphere = 'north' | 'south'

export type SabbatName = 'Imbolc' | 'Ostara' | 'Beltane' | 'Litha' | 'Lammas' | 'Mabon' | 'Samhain' | 'Yule'

export interface Sabbat {
  name: SabbatName
  /** Local calendar date in the requested time zone, YYYY-MM-DD. */
  date: string
  /** Exact instant for solstices and equinoxes; null for fixed cross-quarter dates. */
  at: Date | null
  kind: 'solstice' | 'equinox' | 'cross-quarter'
}

export function hemisphereFromLatitude(lat: number | null | undefined): Hemisphere {
  return typeof lat === 'number' && lat < 0 ? 'south' : 'north'
}

/** The Northern Hemisphere name for each seasonal point, and its Southern counterpart. */
const NORTH_TO_SOUTH: Record<SabbatName, SabbatName> = {
  Imbolc: 'Lammas',
  Ostara: 'Mabon',
  Beltane: 'Samhain',
  Litha: 'Yule',
  Lammas: 'Imbolc',
  Mabon: 'Ostara',
  Samhain: 'Beltane',
  Yule: 'Litha',
}

const SOLAR_POINTS: Array<{ lon: number; north: SabbatName; kind: 'solstice' | 'equinox'; month: number }> = [
  { lon: 0, north: 'Ostara', kind: 'equinox', month: 2 },   // March
  { lon: 90, north: 'Litha', kind: 'solstice', month: 5 },  // June
  { lon: 180, north: 'Mabon', kind: 'equinox', month: 8 },  // September
  { lon: 270, north: 'Yule', kind: 'solstice', month: 11 }, // December
]

const CROSS_QUARTERS: Array<{ north: SabbatName; month: number; day: number }> = [
  { north: 'Imbolc', month: 1, day: 1 },
  { north: 'Beltane', month: 4, day: 1 },
  { north: 'Lammas', month: 7, day: 1 },
  { north: 'Samhain', month: 9, day: 31 },
]

const DAY = 86_400_000

function signedDiff(a: number, b: number): number {
  let d = normalizeDeg(a - b)
  if (d > 180) d -= 360
  return d
}

/** Instant the Sun reaches `lon` (searched across the given UTC month, ±3 days). */
export function sunIngressInstant(year: number, monthIndex: number, lon: number): Date {
  const f = (ms: number) => signedDiff(getSunLongitude(msToJDE(ms)), lon)
  let lo = Date.UTC(year, monthIndex, 1) - 3 * DAY
  const end = Date.UTC(year, monthIndex + 1, 1) + 3 * DAY
  let flo = f(lo)
  for (let t = lo + DAY; t <= end; t += DAY) {
    const ft = f(t)
    if (flo < 0 && ft >= 0) {
      let hi = t
      while (hi - lo > 30_000) {
        const mid = (lo + hi) / 2
        if (f(mid) < 0) lo = mid
        else hi = mid
      }
      return new Date((lo + hi) / 2)
    }
    lo = t
    flo = ft
  }
  throw new Error(`Sun did not reach ${lon}° in ${year}-${monthIndex + 1}`)
}

export function localDateIn(at: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

const pad = (n: number) => String(n).padStart(2, '0')

/** All eight sabbats in `year`, in date order. */
export function getSabbatsForYear(year: number, opts: { hemisphere: Hemisphere; timeZone: string }): Sabbat[] {
  const name = (north: SabbatName) => (opts.hemisphere === 'south' ? NORTH_TO_SOUTH[north] : north)
  const out: Sabbat[] = []
  for (const p of SOLAR_POINTS) {
    const at = sunIngressInstant(year, p.month, p.lon)
    out.push({ name: name(p.north), date: localDateIn(at, opts.timeZone), at, kind: p.kind })
  }
  for (const c of CROSS_QUARTERS) {
    out.push({ name: name(c.north), date: `${year}-${pad(c.month + 1)}-${pad(c.day)}`, at: null, kind: 'cross-quarter' })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** The next sabbat on or after `fromDate` (YYYY-MM-DD), and whole days until it. */
export function getNextSabbat(
  fromDate: string,
  opts: { hemisphere: Hemisphere; timeZone: string },
): { sabbat: Sabbat; daysUntil: number } {
  const year = Number(fromDate.slice(0, 4))
  const candidates = [...getSabbatsForYear(year, opts), ...getSabbatsForYear(year + 1, opts)]
  const sabbat = candidates.find((s) => s.date >= fromDate)
  if (!sabbat) throw new Error(`No sabbat found after ${fromDate}`)
  const daysUntil = Math.round((Date.parse(`${sabbat.date}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / DAY)
  return { sabbat, daysUntil }
}
