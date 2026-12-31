import { featureFlagEnabled } from '@/lib/calendar/calendar-day-routes'

/** Off unless KIAROS_PRACTICE is set. Pages 404 and actions refuse when this is false. */
export function isPracticeEnabled(
  value: string | undefined = process.env.KIAROS_PRACTICE,
): boolean {
  return featureFlagEnabled(value)
}
