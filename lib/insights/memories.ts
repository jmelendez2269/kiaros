import type { Sky } from '../connections/discoveries'
import type { Item } from '../connections/model'
import type { HomeSkyPattern } from './home'

export function memoryPatterns(
  patterns: HomeSkyPattern[],
  skies: Sky[],
  items: Item[],
  today: string,
  retroDates: Record<string, string[]>,
  active: string[],
) {
  const index = new Map(items.map((i) => [i.key, i.label]))
  return patterns
    .map((p) => {
      const retro = new Set([
        ...(retroDates[p.id] ?? []),
        ...p.dates.filter((d) => d.slice(0, 4) !== today.slice(0, 4) || !retroDates[p.id]),
      ])
      const memories = skies
        .filter(
          (s) =>
            s.entry_date <= today &&
            index.has('entry:' + s.id) &&
            (p.type === 'lunar_sign'
              ? s.lunar_sign === p.key
              : p.type === 'lunar_phase'
                ? s.lunar_phase === p.key
                : p.type === 'aspect'
                  ? s.aspects.includes(p.key)
                  : p.type === 'retrograde' && retro.has(s.entry_date)),
        )
        .map((s) => ({ id: s.id, day: s.entry_date, label: index.get('entry:' + s.id)! }))
        .sort((a, b) => b.day.localeCompare(a.day))
      return { ...p, activeToday: active.includes(p.id), memories }
    })
    .sort((a, b) => Number(b.activeToday) - Number(a.activeToday))
}
export type MemoryPattern = ReturnType<typeof memoryPatterns>[number]
export const pretty = (day: string) =>
  new Date(day + 'T12:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
