import { featureFlagEnabled } from '@/lib/calendar/calendar-day-routes'

/** Find a good time. Off unless KIAROS_DATE_FINDER is set. */
export function dateFinderEnabled(
  value: string | undefined = process.env.KIAROS_DATE_FINDER,
): boolean {
  return featureFlagEnabled(value)
}
