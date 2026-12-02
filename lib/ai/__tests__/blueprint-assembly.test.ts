/**
 * Joining a blueprint written in pieces.
 * Run: npx tsx --test lib/ai/__tests__/blueprint-assembly.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { assembleBlueprintPieces, type BlueprintFrame, type BlueprintQuarterPiece } from '../blueprint-assembly'
import { generateWeekList, quarterOfWeek, type BlueprintQuarterNumber } from '../blueprint-system-prompt'

const YEAR = 2027
const START = `${YEAR}-01-01`

const frame: BlueprintFrame = {
  yearTheme: 'Saturn asks for roots',
  yearSummary: 'A year of slow building.',
  quarters: [4, 2, 1, 3, 2].map((quarter) => ({
    quarter,
    theme: `Q${quarter}`,
    intention: 'I make room.',
    focusAreas: [],
    cosmicHighlights: [],
    pushPeriods: [],
    restPeriods: [],
  })),
  pushPeriods: [],
  restPeriods: [],
}

function piece(quarter: BlueprintQuarterNumber, opts: { dropWeek?: number; extraWeek?: number } = {}): BlueprintQuarterPiece {
  const months = [1, 2, 3].map((i) => (quarter - 1) * 3 + i)
  const weeks = generateWeekList(START, YEAR)
    .filter((w) => quarterOfWeek(w.start) === quarter && w.weekNumber !== opts.dropWeek)
    .map((w) => w.weekNumber)
  if (opts.extraWeek) weeks.push(opts.extraWeek)
  return {
    months: months.map((month) => ({ month, theme: `M${month}`, intentions: [], keyTransits: [], moonPhases: [], energyArc: '' })),
    weeks: weeks.map((weekNumber) => ({
      weekNumber,
      theme: `W${weekNumber}`,
      intentions: [],
      energyType: 'rest',
      cosmicContext: '',
      goalCategoryFocus: [],
    })),
  }
}

describe('blueprint pieces', () => {
  it('splits every week of the year into exactly one quarter', () => {
    const grid = generateWeekList(START, YEAR)
    const byQuarter = [1, 2, 3, 4].map((q) => grid.filter((w) => quarterOfWeek(w.start) === q).length)
    assert.equal(byQuarter.reduce((a, b) => a + b, 0), grid.length)
    assert.ok(byQuarter.every((n) => n >= 12 && n <= 14), `quarter sizes ${byQuarter.join(',')}`)
  })

  it('joins four quarters into a full year with dates from the grid', () => {
    const out = assembleBlueprintPieces.assemble(frame, [piece(1), piece(2), piece(3), piece(4)], START, YEAR)
    const grid = generateWeekList(START, YEAR)
    assert.equal(out.months.length, 12)
    assert.deepEqual(out.months.map((m) => m.month), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    assert.equal(out.months[0]?.name, 'January')
    assert.equal(out.weeks.length, grid.length)
    assert.equal(out.weeks[0]?.startDate, `${YEAR}-01-01`)
    assert.equal(out.weeks.at(-1)?.endDate, `${YEAR}-12-31`)
    assert.deepEqual(out.quarters.map((q) => q.quarter), [1, 2, 3, 4])
  })

  it('drops weeks a quarter wrote that belong to another quarter', () => {
    const out = assembleBlueprintPieces.assemble(frame, [piece(1, { extraWeek: 30 }), piece(2), piece(3), piece(4)], START, YEAR)
    assert.equal(out.weeks.filter((w) => w.weekNumber === 30).length, 1)
  })

  it('rejects a quarter missing a week, so that quarter is retried', () => {
    assert.throws(() => assembleBlueprintPieces.checkQuarter(piece(2, { dropWeek: 20 }), 2, START, YEAR), /missing week 20/)
    assert.doesNotThrow(() => assembleBlueprintPieces.checkQuarter(piece(2), 2, START, YEAR))
  })

  it('rejects a quarter missing a month', () => {
    const p = piece(3)
    p.months = p.months.filter((m) => m.month !== 8)
    assert.throws(() => assembleBlueprintPieces.checkQuarter(p, 3, START, YEAR), /missing month August/)
  })

  it('rejects a frame missing a quarter', () => {
    assert.throws(
      () => assembleBlueprintPieces.checkFrame({ ...frame, quarters: frame.quarters.filter((q) => q.quarter !== 3) }),
      /missing quarter 3/,
    )
  })
})
