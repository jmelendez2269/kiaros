/**
 * Essential dignity for the seven classical planets.
 * v1 uses domicile, exaltation, detriment and fall only
 * (reports/Ritual timing scoring research.md).
 */

import type { ZodiacSign } from '@/types/blueprint'
import type { PlanetaryHourRuler } from '@/lib/planetary/planetary-hours'

export type DignityRank = 'domicile' | 'exaltation' | 'detriment' | 'fall' | 'none'

const DOMICILE: Record<PlanetaryHourRuler, readonly ZodiacSign[]> = {
  Sun: ['Leo'],
  Moon: ['Cancer'],
  Mercury: ['Gemini', 'Virgo'],
  Venus: ['Taurus', 'Libra'],
  Mars: ['Aries', 'Scorpio'],
  Jupiter: ['Sagittarius', 'Pisces'],
  Saturn: ['Capricorn', 'Aquarius'],
}

const EXALTATION: Record<PlanetaryHourRuler, ZodiacSign> = {
  Sun: 'Aries',
  Moon: 'Taurus',
  Mercury: 'Virgo',
  Venus: 'Pisces',
  Mars: 'Capricorn',
  Jupiter: 'Cancer',
  Saturn: 'Libra',
}

const DETRIMENT: Record<PlanetaryHourRuler, readonly ZodiacSign[]> = {
  Sun: ['Aquarius'],
  Moon: ['Capricorn'],
  Mercury: ['Sagittarius', 'Pisces'],
  Venus: ['Aries', 'Scorpio'],
  Mars: ['Taurus', 'Libra'],
  Jupiter: ['Gemini', 'Virgo'],
  Saturn: ['Cancer', 'Leo'],
}

const FALL: Record<PlanetaryHourRuler, ZodiacSign> = {
  Sun: 'Libra',
  Moon: 'Scorpio',
  Mercury: 'Pisces',
  Venus: 'Virgo',
  Mars: 'Cancer',
  Jupiter: 'Capricorn',
  Saturn: 'Aries',
}

export function dignityOf(planet: PlanetaryHourRuler, sign: ZodiacSign): DignityRank {
  if (DOMICILE[planet].includes(sign)) return 'domicile'
  if (EXALTATION[planet] === sign) return 'exaltation'
  if (DETRIMENT[planet].includes(sign)) return 'detriment'
  if (FALL[planet] === sign) return 'fall'
  return 'none'
}

export function dignityPoints(rank: DignityRank): number {
  if (rank === 'domicile') return 4
  if (rank === 'exaltation') return 3
  if (rank === 'detriment') return -4
  if (rank === 'fall') return -3
  return 0
}

export function dignityPhrase(planet: PlanetaryHourRuler, sign: ZodiacSign, rank: DignityRank): string {
  if (rank === 'domicile') return `${planet} is in ${sign}, its own sign.`
  if (rank === 'exaltation') return `${planet} is in ${sign}, where it is exalted.`
  if (rank === 'detriment') return `${planet} is in ${sign}, opposite its own sign.`
  if (rank === 'fall') return `${planet} is in ${sign}, where it is in fall.`
  return `${planet} is in ${sign}.`
}
