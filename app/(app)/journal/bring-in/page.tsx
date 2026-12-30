import { auth } from '@clerk/nextjs/server'
import { notFound } from 'next/navigation'
import { ReadingImport } from '@/components/journal/ReadingImport'
import type { ProductEntitlementRecord } from '@/lib/commerce/entitlements'
import { memberHasOracleAccess } from '@/lib/commerce/member-oracle-access'
import {
  isIaJournalEnabled,
  isJournalConsentV2Enabled,
  isMemoryDefaultsEnabled,
  isReadingImportEnabled,
} from '@/lib/feature-flags'
import type { JournalConsentState } from '@/lib/journal/consent'
import { loadJournalMemorySettings } from '@/lib/journal/load-memory-settings'
import { resolveNewEntryConsent } from '@/lib/journal/memory-defaults'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { createServerSupabase } from '@/lib/supabase/server'
import { resolveTodayDateISO } from '@/lib/today/mock-today-date'

export const metadata = { title: 'Bring in a conversation' }

export default async function BringInReadingPage() {
  if (!isReadingImportEnabled()) notFound()

  const supabase = await createServerSupabase()
  const { userId } = await auth()
  const consentV2Enabled = isJournalConsentV2Enabled()
  const memoryDefaultsEnabled = isMemoryDefaultsEnabled() && consentV2Enabled

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('id, birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .maybeSingle()

  const { timeZone } = resolvePlannerLocation(profile)
  const todayISO = resolveTodayDateISO({ timeZone, mockToday: null })

  let hasOracleAccess = false
  let initialConsent: JournalConsentState | undefined
  if (profile?.id && userId) {
    const { data: entitlements } = await supabase.from('product_entitlements').select('*').eq('user_id', profile.id)
    hasOracleAccess = await memberHasOracleAccess(profile.id, (entitlements ?? []) as ProductEntitlementRecord[])
    if (memoryDefaultsEnabled) {
      const memorySettings = await loadJournalMemorySettings(supabase, profile.id)
      initialConsent = resolveNewEntryConsent(memorySettings, hasOracleAccess, undefined)
    }
  }

  return (
    <ReadingImport
      todayISO={todayISO}
      consentV2Enabled={consentV2Enabled}
      memoryDefaultsEnabled={memoryDefaultsEnabled}
      initialConsent={initialConsent}
      hasOracleAccess={hasOracleAccess}
      iaJournalShell={isIaJournalEnabled()}
    />
  )
}
