/**
 * The houses line on Today's Sky now card: which of the member's houses the
 * Moon is moving through today, and where Jupiter and Saturn sit this year.
 * The year line links to the Blueprint's house grid (lib/blueprint/house-grid.ts),
 * which uses the same house rules.
 *
 * Needs a birth time: without a rising sign the Blueprint falls back to solar
 * houses with an explanation, and Today has no room for one, so it says nothing.
 */

import { HOUSE_LABEL, houseLocator } from '@/lib/blueprint/house-grid'
import { ordinal } from '@/lib/blueprint/year-anchors'
import { ZODIAC_SIGNS, type NatalChart, type ZodiacSign } from '@/types/blueprint'

export interface SkyHouses {
  moon: { house: number; ordinal: string; label: string }
  /** Jupiter and Saturn, the slow planets that set the year's backdrop. */
  year: Array<{ planet: 'Jupiter' | 'Saturn'; house: number; ordinal: string }>
}

export function skyHouses(input: {
  chart: NatalChart
  /** The Moon's sign as Today already shows it, so the two never disagree. */
  moonSign: ZodiacSign
  jupiterLon: number
  saturnLon: number
}): SkyHouses | null {
  const { chart } = input
  if (chart.birthTimeUnknown) return null
  const { basis, houseOf } = houseLocator(chart)
  if (basis !== 'chart') return null
  const signIndex = ZODIAC_SIGNS.indexOf(input.moonSign)
  if (signIndex < 0) return null
  // The middle of the sign, so a house with its own cusps reads the sign's house rather than an edge.
  const moonHouse = houseOf(signIndex * 30 + 15)
  const at = (lon: number) => houseOf(lon)
  return {
    moon: { house: moonHouse, ordinal: ordinal(moonHouse), label: HOUSE_LABEL[moonHouse] },
    year: [
      { planet: 'Jupiter', house: at(input.jupiterLon), ordinal: ordinal(at(input.jupiterLon)) },
      { planet: 'Saturn', house: at(input.saturnLon), ordinal: ordinal(at(input.saturnLon)) },
    ],
  }
}
