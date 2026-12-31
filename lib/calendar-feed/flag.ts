import { featureFlagEnabled } from '@/lib/calendar/calendar-day-routes'

/** Off unless KIAROS_CALENDAR_FEED is set. */
export function isCalendarFeedEnabled(
  value: string | undefined = process.env.KIAROS_CALENDAR_FEED,
): boolean {
  return featureFlagEnabled(value)
}
