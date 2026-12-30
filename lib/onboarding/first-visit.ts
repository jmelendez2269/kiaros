import { z } from 'zod'

const line = z.string().trim().min(1).max(600)
export const starter = z.object({
  plan: z.object({
    focus: z.object({ key: z.enum(['create','rest','connect','change','self','explore','custom']), detail: line.optional() }),
    year: line, season: line, month: line, week: line, action: line, why: line, prompt: line,
    variant: z.number().int().nonnegative().max(100),
  }),
  insight: line.optional(),
  sky: z.object({ sun: z.enum(['yes','no']).optional(), moon: z.enum(['yes','no']).optional(), rising: z.enum(['yes','no']).optional(),
    mercury: z.enum(['yes','no']).optional(), venus: z.enum(['yes','no']).optional(), mars: z.enum(['yes','no']).optional() }),
  approximate: z.boolean(),
  added: z.boolean(),
})

export const progress = z.object({
  added: z.boolean(), completed: z.boolean(), feedback: z.string().max(50),
  journalEntryId: line, dismissedAt: line, discoveries: z.array(line).max(30), discoveryDate: line,
}).partial()

export const visitSchema = starter.extend({
  revision: z.number().int().nonnegative(),
  ...progress.shape, added: z.boolean(), completed: z.boolean(), startedAt: line, name: line,
  year: z.number().int().min(2000).max(3000), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})
export type FirstVisit = z.infer<typeof visitSchema> & {previewLine?:string}

export function localDate(now = new Date()) {
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
}

/** What the member told Kairos about their chart on the first visit, for the Blueprint prompt. Skips anything their vision already says. */
export function chartNotes(visit: Pick<FirstVisit, 'insight' | 'approximate'> | null, vision: string | null): string {
  if (!visit) return ''
  const has = (s: string) => !!vision?.includes(s)
  return [
    visit.insight && !has(visit.insight) ? `Chart readings that felt true to them: ${visit.insight}` : '',
    visit.approximate && !has('Birth time is approximate') ? 'Birth time is approximate. Treat time-sensitive placements as tentative.' : '',
  ].filter(Boolean).join('\n')
}
