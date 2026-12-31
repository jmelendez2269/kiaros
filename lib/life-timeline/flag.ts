import { featureFlagEnabled } from '@/lib/calendar/calendar-day-routes'

const OFF = new Set(['0', 'false', 'off', 'no'])

/**
 * Life timeline is on unless KIAROS_LIFE_TIMELINE is an explicit off value.
 * KIAROS_LIFE_TIMELINE=false is the kill switch. Unset stays on.
 *
 * Call this on the server. The env var is not exposed to the browser, so a
 * client component would treat a missing value as on and ignore the kill switch.
 */
export function isLifeTimelineEnabled(
  value: string | undefined = process.env.KIAROS_LIFE_TIMELINE,
): boolean {
  if (value === undefined || value.trim() === '') return true
  if (OFF.has(value.trim().toLowerCase())) return false
  return featureFlagEnabled(value)
}
