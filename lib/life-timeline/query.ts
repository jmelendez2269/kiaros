import { z } from 'zod'
import { isIsoDate } from './dates'

const isoDate = z.string().refine(isIsoDate, 'Use a calendar date as YYYY-MM-DD.')

export const timelineQuerySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  date: isoDate.optional(),
  zoom: z.enum(['months', 'years', 'decades']).optional(),
})

export type TimelineQuery = z.infer<typeof timelineQuerySchema>

export function parseTimelineQuery(input: Record<string, string | string[] | undefined>):
  | { ok: true; data: TimelineQuery }
  | { ok: false; error: string } {
  const flat: Record<string, string | undefined> = {}
  for (const [key, value] of Object.entries(input)) {
    flat[key] = Array.isArray(value) ? value[0] : value
  }
  const parsed = timelineQuerySchema.safeParse(flat)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Those dates could not be read.' }
  }
  if (parsed.data.from && parsed.data.to && parsed.data.from > parsed.data.to) {
    return { ok: false, error: 'The start date sits after the end date.' }
  }
  return { ok: true, data: parsed.data }
}
