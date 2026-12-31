/**
 * Check-in and plan sharing, matching unmerged PR #156.
 * Missing column or table means on. Any other error means off.
 * Used only when this page derives a pattern from those records.
 */

export interface SourceConsent {
  checkIns: boolean
  plans: boolean
  available: boolean
  failed: boolean
}

type Result = {
  data: { include_check_ins?: boolean | null; include_plans?: boolean | null } | null
  error: { code?: string } | null
}

const NOT_MIGRATED = new Set(['42703', 'PGRST204', '42P01', 'PGRST205'])

export function consentFrom({ data, error }: Result): SourceConsent {
  if (error) {
    if (NOT_MIGRATED.has(error.code ?? '')) {
      return { checkIns: true, plans: true, available: false, failed: false }
    }
    return { checkIns: false, plans: false, available: false, failed: true }
  }
  return {
    checkIns: data?.include_check_ins ?? true,
    plans: data?.include_plans ?? true,
    available: true,
    failed: false,
  }
}

export const CONSENT_COLUMNS = 'include_check_ins, include_plans'
