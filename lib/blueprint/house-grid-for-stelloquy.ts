import type { NatalChart } from '@/types/blueprint'
import { houseGridForYear, type HouseGrid, type HouseGridGoal } from './house-grid'
import type { LoadedBlueprint } from './load'

function isNatalChart(value: unknown): value is NatalChart {
  if (!value || typeof value !== 'object') return false
  const chart = value as Partial<NatalChart>
  return typeof chart.sun?.longitude === 'number' && typeof chart.rising === 'string'
}

/**
 * The year by house for Stelloquy's context, or null. Only with full access to
 * the Blueprint's year, the same rule as the Blueprint page, and never throws:
 * Stelloquy answers the same without it.
 */
export function houseGridForStelloquy(input: {
  natalChart: unknown
  birthDate: string | null
  blueprint: LoadedBlueprint | null
  goals: HouseGridGoal[]
}): HouseGrid | null {
  const { blueprint } = input
  if (!blueprint || !isNatalChart(input.natalChart)) return null
  if (blueprint.access && blueprint.access.access !== 'full') return null
  try {
    return houseGridForYear({ chart: input.natalChart, birthDate: input.birthDate, year: blueprint.planYear, goals: input.goals })
  } catch (error) {
    console.error('[stelloquy] house grid unavailable:', error)
    return null
  }
}
