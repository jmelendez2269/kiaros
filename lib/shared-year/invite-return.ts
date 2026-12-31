import 'server-only'

import { cookies } from 'next/headers'
import { isSharedYearEnabled } from './flag'
import { INVITE_COOKIE, invitePath } from './model'
import { previewInvite } from './service'
import { inviteTokenLooksValid } from './token'

/** A join path only when the cookie holds a token that still opens an invite. */
export async function validatedInviteReturnPath(): Promise<string | null> {
  if (!isSharedYearEnabled()) return null
  const jar = await cookies()
  const token = jar.get(INVITE_COOKIE)?.value
  if (!token) return null
  if (!inviteTokenLooksValid(token)) {
    jar.delete(INVITE_COOKIE)
    return null
  }
  const preview = await previewInvite(token)
  if (!preview.success || !preview.data.open) return null
  return invitePath(token)
}

export async function clearInviteCookie(): Promise<void> {
  const jar = await cookies()
  jar.delete(INVITE_COOKIE)
}
