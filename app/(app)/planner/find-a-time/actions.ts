'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { dateFinderEnabled } from '@/lib/timing/flag'
import { PAGE } from '@/lib/timing/copy'
import { chooseSchema, findSchema, outcomeSchema, tuningSchema } from '@/lib/timing/model'
import {
  dateFinderContext,
  findWindows,
  recordOutcome,
  saveChoice,
  saveSettings,
} from '@/lib/timing/service'

type Outcome = { error?: string; data?: unknown }

async function gate(writing: boolean): Promise<{ error: string } | { ctx: NonNullable<Awaited<ReturnType<typeof dateFinderContext>>> }> {
  if (!dateFinderEnabled()) return { error: PAGE.flagOff }
  const { userId } = await auth()
  if (!userId) return { error: PAGE.signIn }
  if (writing && (await requireActivePlannerAccess(userId))) return { error: PAGE.planNeeded }
  const ctx = await dateFinderContext()
  if (!ctx) return { error: 'Could not open your profile.' }
  return { ctx }
}

export async function findWindowsAction(input: unknown): Promise<Outcome> {
  const parsed = findSchema.safeParse(input)
  if (!parsed.success) return { error: PAGE.badRange }
  const g = await gate(false)
  if ('error' in g) return g
  const result = await findWindows(g.ctx, parsed.data)
  if (!result.success) return { error: result.error }
  return { data: result.data }
}

export async function chooseWindowAction(input: unknown): Promise<Outcome> {
  const parsed = chooseSchema.safeParse(input)
  if (!parsed.success) return { error: 'That window could not be saved.' }
  const g = await gate(true)
  if ('error' in g) return g
  const result = await saveChoice(g.ctx, parsed.data)
  if (!result.success) return { error: result.error }
  revalidatePath('/planner/find-a-time')
  revalidatePath('/planner')
  revalidatePath('/calendar')
  return { data: result.data }
}

export async function recordOutcomeAction(input: unknown): Promise<Outcome> {
  const parsed = outcomeSchema.safeParse(input)
  if (!parsed.success) return { error: 'Pick how it went, or skip.' }
  const g = await gate(true)
  if ('error' in g) return g
  const result = await recordOutcome(g.ctx, parsed.data)
  if (!result.success) return { error: result.error }
  revalidatePath('/planner/find-a-time')
  return {}
}

export async function setTuningAction(input: unknown): Promise<Outcome> {
  const parsed = tuningSchema.safeParse(input)
  if (!parsed.success) return { error: 'Could not save that choice.' }
  const g = await gate(true)
  if ('error' in g) return g
  const result = await saveSettings(g.ctx, parsed.data.personalTuning)
  if (!result.success) return { error: result.error }
  revalidatePath('/planner/find-a-time')
  return {}
}
