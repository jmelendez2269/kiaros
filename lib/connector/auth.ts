import 'server-only'

import { auth } from '@clerk/nextjs/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { hashToken, looksLikePersonalToken } from './tokens'

export type ConnectorIdentity = {
  clerkUserId: string
  via: 'oauth' | 'personal' | 'session'
}

function bearer(req: Request): string | null {
  const header = req.headers.get('authorization') ?? ''
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() || null
}

export async function resolveConnectorIdentity(req: Request): Promise<ConnectorIdentity | null> {
  const token = bearer(req)
  if (token && looksLikePersonalToken(token)) {
    const admin = createAdminSupabase()
    const { data } = await admin
      .from('ai_connector_tokens')
      .select('id, user_id, revoked_at')
      .eq('token_hash', hashToken(token))
      .maybeSingle()
    if (!data || data.revoked_at) return null
    const { data: profile } = await admin
      .from('user_profiles')
      .select('clerk_user_id')
      .eq('id', data.user_id)
      .maybeSingle()
    if (!profile?.clerk_user_id) return null
    await admin.from('ai_connector_tokens').update({ last_used_at: new Date().toISOString() }).eq('id', data.id)
    return { clerkUserId: profile.clerk_user_id as string, via: 'personal' }
  }

  try {
    const oauth = await auth({ acceptsToken: 'oauth_token' })
    if (oauth.userId) return { clerkUserId: oauth.userId, via: 'oauth' }
  } catch {
    // Fall through to a signed-in session, used by the in-app prompt path.
  }

  const session = await auth()
  if (session.userId) return { clerkUserId: session.userId, via: 'session' }
  return null
}
