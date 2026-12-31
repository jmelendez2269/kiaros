/**
 * Which followed-forecast moments to show on Today: those starting in the
 * coming week first, soonest first, then ones already under way, ending
 * soonest. Pure. Run tests: npx tsx --test lib/forecasts/__tests__/today.test.ts
 */

export interface DatedMoment {
  period_start: string
  period_end: string
}

/** A theme the astrologer gave no timing for spans the whole year; it isn't news on any one week. */
function wholeYear(m: DatedMoment): boolean {
  const year = m.period_start.slice(0, 4)
  return m.period_start === `${year}-01-01` && m.period_end === `${year}-12-31`
}

/** Topics whose dates cover one day. Whole-year themes stay off a single day. */
export function momentsForDay<T extends DatedMoment>(moments: T[], day: string): T[] {
  return moments.filter((m) => !wholeYear(m) && m.period_start <= day && m.period_end >= day)
}

export function momentsForToday<T extends DatedMoment>(moments: T[], today: string, weekEnd: string, limit = 3): T[] {
  const touching = moments.filter((m) => !wholeYear(m) && m.period_start <= weekEnd && m.period_end >= today)
  const starting = touching
    .filter((m) => m.period_start >= today)
    .sort((a, b) => a.period_start.localeCompare(b.period_start))
  const underWay = touching
    .filter((m) => m.period_start < today)
    .sort((a, b) => a.period_end.localeCompare(b.period_end))
  return [...starting, ...underWay].slice(0, limit)
}
