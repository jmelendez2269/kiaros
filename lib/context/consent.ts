/** Whether a member's check-ins and plans may reach Insights, reviews and Stelloquy. */

export interface SourceConsent {
  checkIns: boolean
  plans: boolean
  /** False until migration 0085 is applied. */
  available: boolean
  /** True when the choice could not be read. */
  failed: boolean
}

type Result = { data: { include_check_ins: boolean; include_plans: boolean } | null; error: { code?: string } | null }

const NOT_MIGRATED = new Set(['42703', 'PGRST204', '42P01', 'PGRST205'])

/** Included by default. Any unexpected failure keeps both out. */
export function consentFrom({ data, error }: Result): SourceConsent {
  if (error) {
    if (NOT_MIGRATED.has(error.code ?? '')) return { checkIns: true, plans: true, available: false, failed: false }
    return { checkIns: false, plans: false, available: false, failed: true }
  }
  return { checkIns: data?.include_check_ins ?? true, plans: data?.include_plans ?? true, available: true, failed: false }
}

export const CONSENT_COLUMNS = 'include_check_ins, include_plans'

/** Runs a read only with consent; otherwise answers as an empty result. */
export function ifShared<R extends { data: unknown }>(allowed: boolean, read: () => PromiseLike<R>): PromiseLike<R> {
  return allowed ? read() : Promise.resolve({ data: [], error: null, count: 0 } as unknown as R)
}
