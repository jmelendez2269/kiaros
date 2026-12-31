import type { SupabaseClient } from '@supabase/supabase-js'

export interface StelloquyConsent {
  checkIns: boolean
  plans: boolean
  forecasts: boolean
}

const NOT_MIGRATED = new Set(['42703', 'PGRST204', '42P01', 'PGRST205'])

type PrefRow = {
  include_forecasts?: boolean | null
  include_check_ins?: boolean | null
  include_plans?: boolean | null
}

/**
 * include_forecasts fails closed on any read error.
 * include_check_ins / include_plans: missing column counts as on; other errors count as off.
 */
export function consentFromPreferences(result: {
  data: PrefRow | null
  error: { code?: string } | null
}): StelloquyConsent {
  if (result.error) {
    const missing = NOT_MIGRATED.has(result.error.code ?? '')
    return {
      forecasts: false,
      checkIns: missing,
      plans: missing,
    }
  }
  return {
    forecasts: result.data?.include_forecasts ?? true,
    checkIns: result.data?.include_check_ins ?? true,
    plans: result.data?.include_plans ?? true,
  }
}

export async function loadStelloquyConsent(db: SupabaseClient): Promise<StelloquyConsent> {
  const withNew = await db
    .from('context_preferences')
    .select('include_forecasts, include_check_ins, include_plans')
    .maybeSingle()

  if (!withNew.error) return consentFromPreferences(withNew)

  if (NOT_MIGRATED.has(withNew.error.code ?? '')) {
    const forecastsOnly = await db.from('context_preferences').select('include_forecasts').maybeSingle()
    if (forecastsOnly.error) {
      if (NOT_MIGRATED.has(forecastsOnly.error.code ?? '')) {
        return { forecasts: true, checkIns: true, plans: true }
      }
      return { forecasts: false, checkIns: false, plans: false }
    }
    return {
      forecasts: forecastsOnly.data?.include_forecasts ?? true,
      checkIns: true,
      plans: true,
    }
  }

  return consentFromPreferences(withNew)
}

export function emptyWhenPrivate<T>(allowed: boolean, rows: readonly T[] | null | undefined): T[] {
  return allowed ? [...(rows ?? [])] : []
}
