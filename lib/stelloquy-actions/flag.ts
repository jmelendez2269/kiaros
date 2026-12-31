import { featureFlagEnabled } from '@/lib/calendar/calendar-day-routes'

/** Server flag. Off unless KIAROS_STELLOQUY_ACTIONS is set. */
export function stelloquyActionsEnabled(
  value: string | undefined = process.env.KIAROS_STELLOQUY_ACTIONS,
): boolean {
  return featureFlagEnabled(value)
}
