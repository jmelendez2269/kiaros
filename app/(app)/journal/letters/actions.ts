'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isSealedLettersEnabled } from '@/lib/feature-flags'
import { MAX_BODY, MAX_TITLE, SKY_KINDS } from '@/lib/letters/model'
import { deleteLetter, letterContext, openLetter, sealLetter } from '@/lib/letters/service'

type Outcome = { error?: string }
type Context = NonNullable<Awaited<ReturnType<typeof letterContext>>>

const sealSchema = z.object({
  title: z.string().trim().max(MAX_TITLE),
  body: z.string().trim().min(1).max(MAX_BODY),
  kind: z.enum(SKY_KINDS),
  opensOn: z.string(),
})

async function run(act: (c: Context) => Promise<{ success: true } | { success: false; error: string }>, writing = false): Promise<Outcome> {
  if (!isSealedLettersEnabled()) return { error: 'Letters are unavailable right now.' }
  const { userId } = await auth()
  if (!userId) return { error: 'Please sign in again.' }
  if (writing && (await requireActivePlannerAccess(userId))) return { error: 'Sealing a new letter comes with an active plan.' }
  const c = await letterContext()
  if (!c) return { error: 'Could not open your profile.' }
  const result = await act(c)
  if (!result.success) return { error: result.error }
  revalidatePath('/journal/letters')
  revalidatePath('/today')
  return {}
}

export async function sealLetterAction(input: z.input<typeof sealSchema>): Promise<Outcome> {
  const parsed = sealSchema.safeParse(input)
  if (!parsed.success) return { error: 'Write a few words before sealing.' }
  return run((c) => sealLetter(c, parsed.data), true)
}

export async function openLetterAction(id: string): Promise<Outcome> {
  if (!z.string().uuid().safeParse(id).success) return { error: 'That letter is no longer here.' }
  return run((c) => openLetter(c, id))
}

export async function deleteLetterAction(id: string): Promise<Outcome> {
  if (!z.string().uuid().safeParse(id).success) return { error: 'That letter is no longer here.' }
  return run((c) => deleteLetter(c, id))
}
