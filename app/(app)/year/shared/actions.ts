'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { isSharedYearEnabled } from '@/lib/shared-year/flag'
import { clearInviteCookie, validatedInviteReturnPath } from '@/lib/shared-year/invite-return'
import { INVITE_COOKIE, MAX_INTENTION, PURPOSES, RELATIONSHIPS } from '@/lib/shared-year/model'
import { inviteTokenLooksValid } from '@/lib/shared-year/token'
import {
  acceptInvite,
  createInvite,
  findWindows,
  leaveSpace,
  loadProfileByClerk,
  previewInvite,
  revokeInvite,
  saveIntention,
  shareJournalNote,
  withdrawJournalNote,
} from '@/lib/shared-year/service'

type Outcome = { error?: string; token?: string; spaceId?: string; next?: string }

async function actor() {
  if (!isSharedYearEnabled()) return { error: 'A shared year is unavailable right now.' } as const
  const { userId } = await auth()
  if (!userId) return { error: 'Please sign in again.' } as const
  const profile = await loadProfileByClerk(userId)
  if (!profile) return { error: 'Your account is still being prepared. Refresh in a moment.' } as const
  return { profile } as const
}

function refresh() {
  revalidatePath('/year/shared')
  revalidatePath('/shared-year')
  revalidatePath('/shared-year/space')
}

export async function createInviteAction(relationship: string): Promise<Outcome> {
  const parsed = z.enum(RELATIONSHIPS).safeParse(relationship)
  if (!parsed.success) return { error: 'Choose partner, friend or cofounder.' }
  const who = await actor()
  if ('error' in who) return who
  const result = await createInvite(who.profile, parsed.data)
  if (!result.success) return { error: result.error }
  refresh()
  return { token: result.data.token }
}

export async function revokeInviteAction(inviteId: string): Promise<Outcome> {
  if (!z.string().uuid().safeParse(inviteId).success) return { error: 'That invite is no longer here.' }
  const who = await actor()
  if ('error' in who) return who
  const result = await revokeInvite(who.profile, inviteId)
  if (!result.success) return { error: result.error }
  refresh()
  return {}
}

export async function acceptInviteAction(token: string): Promise<Outcome> {
  const who = await actor()
  if ('error' in who) return who
  const result = await acceptInvite(who.profile, token)
  if (!result.success) return { error: result.error }
  await clearInviteCookie()
  refresh()
  return {
    spaceId: result.data.spaceId,
    next: result.data.onboardingComplete ? `/year/shared?space=${result.data.spaceId}` : `/shared-year/space?space=${result.data.spaceId}`,
  }
}

export async function rememberInviteAction(token: string): Promise<Outcome> {
  if (!isSharedYearEnabled()) return { error: 'A shared year is unavailable right now.' }
  if (!inviteTokenLooksValid(token)) return { error: 'This invite link is not valid.' }
  const preview = await previewInvite(token)
  if (!preview.success || !preview.data.open) return { error: 'This invite is no longer open.' }
  const jar = await cookies()
  jar.set(INVITE_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 14 })
  return {}
}

export async function declineInviteAction(): Promise<Outcome> {
  if (!isSharedYearEnabled()) return { error: 'A shared year is unavailable right now.' }
  await clearInviteCookie()
  return { next: '/' }
}

export async function resumeInviteAction(): Promise<Outcome> {
  const next = await validatedInviteReturnPath()
  return next ? { next } : {}
}

export async function findWindowsAction(input: { spaceId: string; purpose: string; from: string; to: string }): Promise<Outcome & { windows?: unknown }> {
  const parsed = z.object({
    spaceId: z.string().uuid(),
    purpose: z.enum(PURPOSES),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }).safeParse(input)
  if (!parsed.success) return { error: 'Choose a purpose and a date range.' }
  const who = await actor()
  if ('error' in who) return who
  const result = await findWindows(who.profile, parsed.data.spaceId, parsed.data.purpose, parsed.data.from, parsed.data.to)
  if (!result.success) return { error: result.error }
  return { windows: result.data }
}

export async function saveIntentionAction(spaceId: string, body: string): Promise<Outcome> {
  const parsed = z.object({ spaceId: z.string().uuid(), body: z.string().trim().min(1).max(MAX_INTENTION) }).safeParse({ spaceId, body })
  if (!parsed.success) return { error: 'Write a short intention for this space.' }
  const who = await actor()
  if ('error' in who) return who
  const result = await saveIntention(who.profile, parsed.data.spaceId, parsed.data.body)
  if (!result.success) return { error: result.error }
  refresh()
  return {}
}

export async function shareJournalAction(spaceId: string, entryId: string): Promise<Outcome> {
  const parsed = z.object({ spaceId: z.string().uuid(), entryId: z.string().uuid() }).safeParse({ spaceId, entryId })
  if (!parsed.success) return { error: 'Choose one of your journal entries.' }
  const who = await actor()
  if ('error' in who) return who
  const result = await shareJournalNote(who.profile, parsed.data.spaceId, parsed.data.entryId)
  if (!result.success) return { error: result.error }
  refresh()
  return {}
}

export async function withdrawNoteAction(noteId: string): Promise<Outcome> {
  if (!z.string().uuid().safeParse(noteId).success) return { error: 'That note is no longer here.' }
  const who = await actor()
  if ('error' in who) return who
  const result = await withdrawJournalNote(who.profile, noteId)
  if (!result.success) return { error: result.error }
  refresh()
  return {}
}

export async function leaveSpaceAction(spaceId: string): Promise<Outcome> {
  if (!z.string().uuid().safeParse(spaceId).success) return { error: 'This shared year is no longer open.' }
  const who = await actor()
  if ('error' in who) return who
  const result = await leaveSpace(who.profile, spaceId)
  if (!result.success) return { error: result.error }
  refresh()
  return { next: who.profile.onboarding_completed_at ? '/year/shared' : '/shared-year' }
}
