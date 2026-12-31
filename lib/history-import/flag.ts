import { featureFlagEnabled } from '@/lib/calendar/calendar-day-routes'

/** History import. Off unless KIAROS_HISTORY_IMPORT is set. */
export function historyImportEnabled(
  value: string | undefined = process.env.KIAROS_HISTORY_IMPORT,
): boolean {
  return featureFlagEnabled(value)
}
