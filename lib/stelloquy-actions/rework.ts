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

export function previewWeekChanges(
  weeks: Array<{
    weekNumber: number
    startDate: string
    endDate: string
    theme: string
    intentions: string[]
    energyType: string
    cosmicContext: string
  }>,
  patches: WeekPatch[],
) {
  return patches.flatMap((patch) => {
    const current = weeks.find((week) => week.weekNumber === patch.weekNumber)
    if (!current) return []
    return [{
      weekNumber: patch.weekNumber,
      startDate: current.startDate,
      endDate: current.endDate,
      current: {
        theme: current.theme,
        intentions: current.intentions,
        energyType: current.energyType,
        cosmicContext: current.cosmicContext,
      },
      proposed: {
        theme: patch.theme,
        intentions: patch.intentions,
        energyType: patch.energyType,
        cosmicContext: patch.cosmicContext,
      },
    }]
  })
}
