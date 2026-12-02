/**
 * blueprint-assembly.ts
 *
 * Checks the pieces of a blueprint written in parts (blueprint-pieces.ts) and
 * joins them into one BlueprintOutput, the shape the app already stores and
 * reads. No model calls and no DB here, so it can be tested on its own.
 *
 * Run: npx tsx --test lib/ai/__tests__/blueprint-assembly.test.ts
 */

import {
  generateWeekList,
  monthName,
  monthsOfQuarter,
  quarterOfWeek,
  type BlueprintQuarterNumber,
} from './blueprint-system-prompt'
import type {
  BlueprintOutput,
  EnergyType,
  MonthBlueprint,
  MoonPhase,
  PeriodRange,
  QuarterBlueprint,
  WeekBlueprint,
} from '@/types/blueprint'

export interface BlueprintFrame {
  yearTheme: string
  yearSummary: string
  quarters: QuarterBlueprint[]
  pushPeriods: PeriodRange[]
  restPeriods: PeriodRange[]
}

export interface BlueprintQuarterPiece {
  months: Array<{
    month: number
    theme: string
    intentions: string[]
    keyTransits: string[]
    moonPhases: Array<{ phase: MoonPhase; date: string; significance: string }>
    energyArc: string
  }>
  weeks: Array<{
    weekNumber: number
    theme: string
    intentions: string[]
    energyType: EnergyType
    cosmicContext: string
    goalCategoryFocus: string[]
  }>
}

function weeksOfQuarter(startDate: string, planYear: number, quarter: BlueprintQuarterNumber) {
  return generateWeekList(startDate, planYear).filter((w) => quarterOfWeek(w.start) === quarter)
}

function checkFrame(frame: BlueprintFrame): void {
  if (!frame.yearTheme?.trim() || !frame.yearSummary?.trim()) {
    throw new Error('the frame is missing the year theme or summary')
  }
  const numbers = frame.quarters.map((q) => q.quarter)
  for (const expected of [1, 2, 3, 4]) {
    if (!numbers.includes(expected)) throw new Error(`the frame is missing quarter ${expected}`)
  }
}

function checkQuarter(
  piece: BlueprintQuarterPiece,
  quarter: BlueprintQuarterNumber,
  startDate: string,
  planYear: number,
): void {
  const months = new Set(piece.months.map((m) => m.month))
  const missingMonths = monthsOfQuarter(quarter).filter((m) => !months.has(m))
  if (missingMonths.length > 0) {
    throw new Error(`quarter ${quarter} is missing month ${missingMonths.map(monthName).join(', ')}`)
  }
  const weeks = new Set(piece.weeks.map((w) => w.weekNumber))
  const missingWeeks = weeksOfQuarter(startDate, planYear, quarter)
    .map((w) => w.weekNumber)
    .filter((n) => !weeks.has(n))
  if (missingWeeks.length > 0) {
    throw new Error(`quarter ${quarter} is missing week ${missingWeeks.join(', ')}`)
  }
}

/**
 * Joins the frame and the four quarters. Months and weeks are taken only for
 * the numbers that belong to each quarter (anything extra is dropped, the
 * first copy of a duplicate wins), and week dates and month names come from
 * the week grid rather than the model.
 */
function assemble(
  frame: BlueprintFrame,
  pieces: BlueprintQuarterPiece[],
  startDate: string,
  planYear: number,
): BlueprintOutput {
  const months: MonthBlueprint[] = []
  const weeks: WeekBlueprint[] = []

  pieces.forEach((piece, index) => {
    const quarter = (index + 1) as BlueprintQuarterNumber

    for (const number of monthsOfQuarter(quarter)) {
      const m = piece.months.find((candidate) => candidate.month === number)
      if (!m) throw new Error(`quarter ${quarter} is missing month ${monthName(number)}`)
      months.push({
        month: number,
        name: monthName(number),
        theme: m.theme,
        intentions: m.intentions,
        keyTransits: m.keyTransits,
        moonPhases: m.moonPhases,
        energyArc: m.energyArc,
      })
    }

    for (const slot of weeksOfQuarter(startDate, planYear, quarter)) {
      const w = piece.weeks.find((candidate) => candidate.weekNumber === slot.weekNumber)
      if (!w) throw new Error(`quarter ${quarter} is missing week ${slot.weekNumber}`)
      weeks.push({
        weekNumber: slot.weekNumber,
        startDate: slot.start,
        endDate: slot.end,
        theme: w.theme,
        intentions: w.intentions,
        energyType: w.energyType,
        cosmicContext: w.cosmicContext,
        goalCategoryFocus: w.goalCategoryFocus,
      })
    }
  })

  const quarters = [...frame.quarters]
    .filter((q, i, all) => all.findIndex((other) => other.quarter === q.quarter) === i)
    .filter((q) => q.quarter >= 1 && q.quarter <= 4)
    .sort((a, b) => a.quarter - b.quarter)

  return {
    yearTheme: frame.yearTheme,
    yearSummary: frame.yearSummary,
    quarters,
    months,
    weeks,
    pushPeriods: frame.pushPeriods,
    restPeriods: frame.restPeriods,
  }
}

export const assembleBlueprintPieces = { checkFrame, checkQuarter, assemble }
