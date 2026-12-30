import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { CONSENT_COLUMNS, consentFrom, type SourceConsent } from './consent'

export { ifShared } from './consent'

function settle(result: Parameters<typeof consentFrom>[0]): SourceConsent {
  const consent = consentFrom(result)
  if (consent.failed) console.error('[context] consent unavailable', result.error?.code)
  return consent
}

/** For background work and callers that already hold a member id. */
export async function loadConsent(userId: string): Promise<SourceConsent> {
  return settle(await createAdminSupabase().from('context_preferences').select(CONSENT_COLUMNS).eq('user_id', userId).maybeSingle())
}

/** For callers holding the member's own client. */
export async function loadOwnConsent(db: SupabaseClient): Promise<SourceConsent> {
  return settle(await db.from('context_preferences').select(CONSENT_COLUMNS).maybeSingle())
}

/** For generated content that will be stored: failing is better than saving a gap. */
export async function requireConsent(userId: string): Promise<SourceConsent> {
  const consent = await loadConsent(userId)
  if (consent.failed) throw new Error('Sharing choices are temporarily unavailable')
  return consent
}

/** Throws when a source was withdrawn while something was being written from it. */
export async function assertStillShared(userId: string, before: Pick<SourceConsent, 'checkIns' | 'plans'>) {
  const now = await requireConsent(userId)
  if ((before.checkIns && !now.checkIns) || (before.plans && !now.plans))
    throw new Error('Sharing choices changed while this was being written')
}
