/**
 * Lots of Fortune and Spirit, after Vettius Valens (Anthology).
 *
 * Day birth (Sun above the horizon): Fortune = ASC + Moon - Sun, Spirit = ASC + Sun - Moon.
 * Night birth: the two formulas swap. Both lots need a birth time, because both need the Ascendant.
 *
 * Tradition: Hellenistic astrology, Vettius Valens. Software calculates the longitudes.
 */

import { lonToDegreeInSign, lonToSign, normalizeDeg } from '@/lib/ephemeris/astronomia-adapter'
import type { NatalChart, ZodiacSign } from '@/types/blueprint'

export interface LotPosition {
  longitude: number
  sign: ZodiacSign
  degree: number
}

export interface NatalLots {
  fortune: LotPosition
  spirit: LotPosition
  diurnal: boolean
}

function lotAt(longitude: number): LotPosition {
  const lon = normalizeDeg(longitude)
  return { longitude: lon, sign: lonToSign(lon), degree: lonToDegreeInSign(lon) }
}

/** Whole-sign houses 7 to 12 sit above the horizon. House 1 is just below the Ascendant until the Sun rises into the 12th. */
export function sunAboveHorizon(sunLon: number, ascLon: number): boolean {
  return normalizeDeg(sunLon - ascLon) >= 180
}

export function computeNatalLots(chart: NatalChart): NatalLots | null {
  if (chart.birthTimeUnknown || chart.ascendantLongitude == null) return null
  const asc = chart.ascendantLongitude
  const sun = chart.sun.longitude
  const moon = chart.moon.longitude
  const diurnal = sunAboveHorizon(sun, asc)
  const fortuneLon = diurnal ? asc + moon - sun : asc + sun - moon
  const spiritLon = diurnal ? asc + sun - moon : asc + moon - sun
  return {
    fortune: lotAt(fortuneLon),
    spirit: lotAt(spiritLon),
    diurnal,
  }
}

export function signIndex(sign: ZodiacSign): number {
  const signs: ZodiacSign[] = [
    'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
    'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
  ]
  return signs.indexOf(sign)
}

export function signFromIndex(index: number): ZodiacSign {
  const signs: ZodiacSign[] = [
    'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
    'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
  ]
  return signs[((index % 12) + 12) % 12]
}

/** Whole-sign place of `sign` counted from `fromSign` (1 = same sign). */
export function placeFrom(fromSign: ZodiacSign, sign: ZodiacSign): number {
  return ((signIndex(sign) - signIndex(fromSign) + 12) % 12) + 1
}
