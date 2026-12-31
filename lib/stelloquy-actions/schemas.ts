import { z } from 'zod'

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const skyInputSchema = z.object({
  date: isoDate,
})

export const timelineInputSchema = z.object({
  start: isoDate,
  end: isoDate,
}).refine((v) => v.start <= v.end, { message: 'The start date comes first.' })
  .refine((v) => {
    const days = (Date.parse(`${v.end}T12:00:00Z`) - Date.parse(`${v.start}T12:00:00Z`)) / 86400000
    return days <= 61
  }, { message: 'Keep the range to 62 days or fewer.' })

export const windowInputSchema = z.object({
  intention: z.string().trim().min(2).max(120),
  start: isoDate,
  end: isoDate,
}).refine((v) => v.start <= v.end, { message: 'The start date comes first.' })

export const plannerChangeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    title: z.string().trim().min(1).max(160),
    itemDate: isoDate,
    startMinute: z.number().int().min(0).max(1439).nullable().optional(),
    durationMinutes: z.number().int().min(5).max(720).optional(),
  }),
  z.object({
    action: z.literal('move'),
    itemId: z.string().uuid(),
    itemDate: isoDate,
  }),
  z.object({
    action: z.literal('set_aside'),
    itemId: z.string().uuid(),
  }),
])

export const plannerProposalInputSchema = z.object({
  summary: z.string().trim().min(1).max(400),
  changes: z.array(plannerChangeSchema).min(1).max(5),
})

export const weekPatchSchema = z.object({
  weekNumber: z.number().int().min(1).max(53),
  theme: z.string().trim().min(1).max(160),
  intentions: z.array(z.string().trim().min(1).max(200)).min(1).max(4),
  energyType: z.enum(['push', 'rest', 'reflect', 'initiate']),
  cosmicContext: z.string().trim().min(1).max(600),
})

export const yearReworkInputSchema = z.object({
  lifeChange: z.string().trim().min(8).max(800),
  weeks: z.array(weekPatchSchema).max(40).optional(),
})

export const yearReworkStoredSchema = z.object({
  lifeChange: z.string().trim().min(8).max(800),
  planYear: z.number().int().min(2000).max(3000),
  previousVersion: z.number().int().min(1),
  weeks: z.array(weekPatchSchema).min(1).max(40),
})

export const setAsideRestoreSchema = z.object({
  id: z.string().uuid(),
})

export const proposalDecisionSchema = z.object({
  proposalId: z.string().uuid(),
  decision: z.enum(['approve', 'decline']),
})

export const restoreBlueprintSchema = z.object({
  planYear: z.number().int().min(2000).max(3000),
  version: z.number().int().min(1),
})

export const traditionsAskSchema = z.object({
  question: z.string().trim().min(4).max(800),
  left: z.enum(['evolutionary', 'karmic', 'psychological', 'traditional', 'synthesis']),
  right: z.enum(['evolutionary', 'karmic', 'psychological', 'traditional', 'synthesis']),
}).refine((v) => v.left !== v.right, { message: 'Pick two different traditions.' })

export type PlannerChange = z.infer<typeof plannerChangeSchema>
export type WeekPatch = z.infer<typeof weekPatchSchema>
