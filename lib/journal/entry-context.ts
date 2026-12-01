/**
 * The context a journal entry was written in: the area, week and theme it
 * was opened with (from an Area window, a curriculum session or Today's
 * intention). The composer saves these inside the entry's transit_context,
 * alongside the sky. Pure: no server imports, so it is unit-testable.
 */

export interface EntryContext {
  /** The area's name as the Area page shows it, e.g. "Career" or "Study". */
  area: string | null
  week: number | null
  theme: string | null
}

const EMPTY: EntryContext = { area: null, week: null, theme: null }

const text = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null

/** Reads the context out of an entry's transit_context. Anything unexpected reads as no context. */
export function entryContext(transitContext: unknown): EntryContext {
  if (!transitContext || typeof transitContext !== 'object' || Array.isArray(transitContext)) return EMPTY
  const record = transitContext as Record<string, unknown>
  const week = typeof record.week === 'number' && Number.isInteger(record.week) && record.week >= 1 && record.week <= 53 ? record.week : null
  return { area: text(record.area, 120), week, theme: text(record.theme, 200) }
}

/** A short label for the chip on an entry, e.g. "Career · week 12", or null when it has no context. */
export function entryContextLabel(context: EntryContext): string | null {
  if (!context.area && !context.week) return null
  if (context.area && context.week) return `${context.area} · week ${context.week}`
  return context.area ?? `Week ${context.week}`
}

/** How many entries were written for each area, most first. Entries with no area are left out. */
export function countByArea(transitContexts: unknown[]): Array<{ area: string; count: number }> {
  const counts = new Map<string, number>()
  for (const raw of transitContexts) {
    const { area } = entryContext(raw)
    if (area) counts.set(area, (counts.get(area) ?? 0) + 1)
  }
  return [...counts.entries()].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count || a.area.localeCompare(b.area))
}
