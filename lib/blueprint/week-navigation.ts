import type { WeekBlueprint } from '@/types/blueprint'

export function openingWeek(weeks: Pick<WeekBlueprint, 'endDate'>[], today: string) {
  const next = weeks.findIndex(w => w.endDate >= today)
  return next < 0 ? weeks.length - 1 : next
}

export function weekQuarter(start: string, year: number) {
  if (Number(start.slice(0, 4)) < year) return 1
  return Math.ceil(Number(start.slice(5, 7)) / 3)
}
