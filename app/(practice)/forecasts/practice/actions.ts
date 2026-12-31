'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { isPracticeEnabled } from '@/lib/practice/flag'
import {
  codeSchema,
  firstIssue,
  noteSchema,
  recapSchema,
  tokenSchema,
  uuidSchema,
} from '@/lib/practice/schema'
import {
  acceptInvite,
  endSpace,
  followGuide,
  practiceContext,
  recordCodeReferral,
  saveGuideReflection,
  saveNote,
  sendRecap,
  unfollowGuide,
  type PracticeContext,
} from '@/lib/practice/service'
import { z } from 'zod'

type Outcome = { error?: string; spaceId?: string }

async function run(
  act: (c: PracticeContext) => Promise<{ success: true; data?: unknown } | { success: false; error: string }>,
): Promise<Outcome> {
  if (!isPracticeEnabled()) return { error: 'Practice tools are unavailable right now.' }
  const { userId } = await auth()
  if (!userId) return { error: 'Please sign in again.' }
  const c = await practiceContext()
  if (!c) return { error: 'Your account is still being set up. Please refresh in a moment.' }
  const result = await act(c)
  if (!result.success) return { error: result.error }
  const data = result.data as { spaceId?: string } | null | undefined
  return { spaceId: data?.spaceId }
}

export async function acceptInviteAction(token: string): Promise<Outcome> {
  if (!tokenSchema.safeParse(token).success) return { error: 'This invite is no longer here.' }
  const outcome = await run((c) => acceptInvite(c, token))
  if (outcome.spaceId) revalidatePath(`/forecasts/practice/with/${outcome.spaceId}`)
  return outcome
}

export async function saveNoteAction(input: unknown): Promise<Outcome> {
  const parsed = noteSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const outcome = await run((c) => saveNote(c, parsed.data))
  if (!outcome.error) revalidatePath(`/forecasts/practice/with/${parsed.data.spaceId}`)
  return outcome
}

export async function sendRecapAction(input: unknown): Promise<Outcome> {
  const parsed = recapSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const outcome = await run((c) => sendRecap(c, parsed.data))
  if (!outcome.error) revalidatePath(`/forecasts/practice/with/${parsed.data.spaceId}`)
  return outcome
}

export async function endClientSpaceAction(spaceId: string): Promise<Outcome> {
  if (!uuidSchema.safeParse(spaceId).success) return { error: 'That space is no longer here.' }
  const outcome = await run((c) => endSpace(c, spaceId))
  if (!outcome.error) revalidatePath(`/forecasts/practice/with/${spaceId}`)
  return outcome
}

export async function followGuideAction(code: string): Promise<Outcome> {
  if (!codeSchema.safeParse(code).success) return { error: 'That guide is no longer here.' }
  const outcome = await run((c) => followGuide(c, code))
  if (!outcome.error) revalidatePath(`/forecasts/practice/g/${code}`)
  return outcome
}

export async function unfollowGuideAction(guideId: string, code: string): Promise<Outcome> {
  if (!uuidSchema.safeParse(guideId).success || !codeSchema.safeParse(code).success) {
    return { error: 'That guide is no longer here.' }
  }
  const outcome = await run((c) => unfollowGuide(c, guideId))
  if (!outcome.error) revalidatePath(`/forecasts/practice/g/${code}`)
  return outcome
}

const reflectionSchema = z.object({
  guideId: uuidSchema,
  entryId: uuidSchema,
  code: codeSchema,
  body: z.string().trim().min(1, 'Write a reflection before saving.').max(4000),
})

export async function saveReflectionAction(input: unknown): Promise<Outcome> {
  const parsed = reflectionSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const outcome = await run((c) => saveGuideReflection(c, parsed.data))
  if (!outcome.error) revalidatePath(`/forecasts/practice/g/${parsed.data.code}`)
  return outcome
}

export async function recordCodeReferralAction(code: string): Promise<Outcome> {
  if (!codeSchema.safeParse(code).success) return { error: 'That referral link is no longer here.' }
  return run((c) => recordCodeReferral(c, code))
}
