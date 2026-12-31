/**
 * The sky on one date, calculated from the ephemeris. No interpretation.
 */

import {
  getDailyLongitudesForDate,
  getLunarPhaseLabel,
  getMoonIllumination,
  lonToDegreeInSign,
  lonToSign,
} from '@/lib/ephemeris/astronomia-adapter'
import type { LunarPhase, NatalChart, Planet, ZodiacSign } from '@/types/blueprint'
import { majorTransitsOnDate, type MajorTransit } from './transits'

export interface SkyBody {
  name: Planet | 'Moon'
  sign: ZodiacSign
  degree: number
  longitude: number
}

export interface DaySky {
  date: string
  moonPhase: LunarPhase
  moonIllumination: number
  moonSign: ZodiacSign
  bodies: SkyBody[]
  transits: MajorTransit[]
}

const BODY_KEYS = [
  ['Sun', 'sun'],
  ['Moon', 'moon'],
  ['Mercury', 'mercury'],
  ['Venus', 'venus'],
  ['Mars', 'mars'],
  ['Jupiter', 'jupiter'],
  ['Saturn', 'saturn'],
  ['Uranus', 'uranus'],
  ['Neptune', 'neptune'],
  ['Pluto', 'pluto'],
] as const

export function skyOnDate(date: string, chart: NatalChart | null): DaySky {
  const lon = getDailyLongitudesForDate(date)
  const bodies: SkyBody[] = BODY_KEYS.map(([name, key]) => ({
    name,
    sign: lonToSign(lon[key]),
    degree: lonToDegreeInSign(lon[key]),
    longitude: lon[key],
  }))
  return {
    date,
    moonPhase: getLunarPhaseLabel(lon.sun, lon.moon),
    moonIllumination: getMoonIllumination(lon.sun, lon.moon),
    moonSign: lonToSign(lon.moon),
    bodies,
    transits: chart ? majorTransitsOnDate(date, chart) : [],
  }
}
