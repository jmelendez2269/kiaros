import 'server-only'

import { stationLocalDate } from './series'
import type { StationDay } from './turns'

/** A resolver for `turnsOn`, in the member's timezone. */
export function stationDayIn(timeZone: string): StationDay {
  return (planet, keyDate) => stationLocalDate(planet, keyDate, timeZone)
}
