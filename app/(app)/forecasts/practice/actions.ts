'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isPracticeEnabled } from '@/lib/practice/flag'
import {
  firstIssue,
  guideEntrySchema,
  guideSchema,
  momentSchema,
  optOutSchema,
  profileSchema,
  spaceSchema,
  uuidSchema,
} from '@/lib/practice/schema'
import {
  addGuideEntry,
  addMoment,
  createGuide,
  createInvite,
  createSpace,
  endSpace,
  practiceContext,
  publishGuide,
  savePracticeProfile,
  submitOptOut,
  type PracticeContext,
} from '@/lib/practice/service'

type Outcome = { error?: string; id?: string; token?: string; expiresAt?: string }

async function run(
  act: (c: PracticeContext) => Promise<{ success: true; data?: unknown } | { success: false; error: string }>,
  opts: { plan?: boolean } = { plan: true },
): Promise<Outcome> {
  if (!isPracticeEnabled()) return { error: 'Practice tools are unavailable right now.' }
  const { userId } = await auth()
  if (!userId) return { error: 'Please sign in again.' }
  if (opts.plan !== false && (await requireActivePlannerAccess(userId))) {
    return { error: 'The practice side comes with an active plan.' }
  }
  const c = await practiceContext()
  if (!c) return { error: 'Could not open your profile.' }
  const result = await act(c)
  if (!result.success) return { error: result.error }
  revalidatePath('/forecasts/practice')
  revalidatePath('/forecasts')
  const data = result.data as { id?: string; token?: string; expiresAt?: string } | null | undefined
  return { id: data?.id, token: data?.token, expiresAt: data?.expiresAt }
}

export async function saveProfileAction(input: unknown): Promise<Outcome> {
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  return run((c) => savePracticeProfile(c, parsed.data))
}

export async function createSpaceAction(input: unknown): Promise<Outcome> {
  const parsed = spaceSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  return run((c) => createSpace(c, parsed.data))
}

export async function addMomentAction(input: unknown): Promise<Outcome> {
  const parsed = momentSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const outcome = await run((c) => addMoment(c, parsed.data))
  if (!outcome.error) revalidatePath(`/forecasts/practice/spaces/${parsed.data.spaceId}`)
  return outcome
}

export async function createInviteAction(spaceId: string): Promise<Outcome> {
  if (!uuidSchema.safeParse(spaceId).success) return { error: 'That space is no longer here.' }
  const outcome = await run((c) => createInvite(c, spaceId))
  if (!outcome.error) revalidatePath(`/forecasts/practice/spaces/${spaceId}`)
  return outcome
}

export async function endSpaceAction(spaceId: string): Promise<Outcome> {
  if (!uuidSchema.safeParse(spaceId).success) return { error: 'That space is no longer here.' }
  const outcome = await run((c) => endSpace(c, spaceId), { plan: false })
  if (!outcome.error) {
    revalidatePath(`/forecasts/practice/spaces/${spaceId}`)
    revalidatePath(`/forecasts/practice/with/${spaceId}`)
  }
  return outcome
}

export async function createGuideAction(input: unknown): Promise<Outcome> {
  const parsed = guideSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  return run((c) => createGuide(c, parsed.data))
}

export async function addGuideEntryAction(input: unknown): Promise<Outcome> {
  const parsed = guideEntrySchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const outcome = await run((c) => addGuideEntry(c, parsed.data))
  if (!outcome.error) revalidatePath(`/forecasts/practice/guides/${parsed.data.guideId}`)
  return outcome
}

export async function publishGuideAction(guideId: string): Promise<Outcome> {
  if (!uuidSchema.safeParse(guideId).success) return { error: 'That guide is no longer here.' }
  const outcome = await run((c) => publishGuide(c, guideId))
  if (!outcome.error) revalidatePath(`/forecasts/practice/guides/${guideId}`)
  return outcome
}

export async function submitOptOutAction(input: unknown): Promise<Outcome> {
  const parsed = optOutSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  return run((c) => submitOptOut(c, parsed.data), { plan: false })
}
