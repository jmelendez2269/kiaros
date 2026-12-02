/**
 * Which followed-forecast moments to show on Today: those starting in the
 * coming week first, soonest first, then ones already under way, ending
 * soonest. Pure. Run tests: npx tsx --test lib/forecasts/__tests__/today.test.ts
 */

export interface DatedMoment {
  period_start: string
  period_end: string
}

export function momentsForToday<T extends DatedMoment>(moments: T[], today: string, weekEnd: string, limit = 3): T[] {
  const touching = moments.filter((m) => m.period_start <= weekEnd && m.period_end >= today)
  const starting = touching
    .filter((m) => m.period_start >= today)
    .sort((a, b) => a.period_start.localeCompare(b.period_start))
  const underWay = touching
    .filter((m) => m.period_start < today)
    .sort((a, b) => a.period_end.localeCompare(b.period_end))
  return [...starting, ...underWay].slice(0, limit)
}
