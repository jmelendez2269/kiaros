import { featureFlagEnabled } from '@/lib/calendar/calendar-day-routes'

/** Shared year spaces. Off unless KIAROS_SHARED_YEAR is set. */
export function isSharedYearEnabled(): boolean {
  return featureFlagEnabled(process.env.KIAROS_SHARED_YEAR)
}
