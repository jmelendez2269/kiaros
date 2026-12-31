import { featureFlagEnabled } from '@/lib/calendar/calendar-day-routes'

/** Send-only AI connector. Off unless KIAROS_AI_CONNECTOR is set. */
export function aiConnectorEnabled(
  value: string | undefined = process.env.KIAROS_AI_CONNECTOR,
): boolean {
  return featureFlagEnabled(value)
}
