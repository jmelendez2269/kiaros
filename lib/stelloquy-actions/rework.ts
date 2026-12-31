import type { WeekBlueprint } from '@/types/blueprint'
import type { WeekPatch } from './schemas'

export function mergeFutureWeeks(
  weeks: WeekBlueprint[],
  patches: WeekPatch[],
  today: string,
): WeekBlueprint[] {
  const byNumber = new Map(patches.map((p) => [p.weekNumber, p]))
  return weeks.map((week) => {
    if (week.endDate < today) return week
    const patch = byNumber.get(week.weekNumber)
    if (!patch) return week
    return {
      ...week,
      theme: patch.theme,
      intentions: patch.intentions,
      energyType: patch.energyType,
      cosmicContext: patch.cosmicContext,
    }
  })
}
