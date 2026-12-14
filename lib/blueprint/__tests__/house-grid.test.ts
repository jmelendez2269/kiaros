/**
 * The year by house, calculated from the real 2026 sky.
 * Run: npx tsx --test lib/blueprint/__tests__/house-grid.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { NatalChart } from '@/types/blueprint'
import { areaHouseCells, buildHouseGrid, houseLocator, levelFor, slowSeriesForYear, spanWords } from '../house-grid'
import { eclipsesInYear, profectionYears } from '../year-anchors'

const pos = (longitude: number) => ({ longitude, sign: 'Aries' as const, degree: longitude % 30, house: 1 })
/** Rising Aries, whole signs: house n is the nth sign from Aries. Sun at 10° Cancer (4th), Venus at 18° Aquarius (11th). */
const natal: NatalChart = {
  sun: pos(100), moon: pos(200), mercury: pos(110), venus: pos(318), mars: pos(310),
  jupiter: pos(20), saturn: pos(250), uranus: pos(280), neptune: pos(290), pluto: pos(230),
  rising: 'Aries', birthTimeUnknown: false, houseSystem: 'whole_sign', ascendantLongitude: 5, midheavenLongitude: 275,
}

function grid2026(chart: NatalChart = natal, goals: Array<{ title: string; areaName: string }> = []) {
  return buildHouseGrid({
    chart,
    year: 2026,
    series: slowSeriesForYear(2026),
    eclipses: eclipsesInYear(2026),
    profection: profectionYears(chart, '1990-03-04', 2026),
    goals,
  })
}

describe('slowSeriesForYear', () => {
  it('covers every day of 2026', () => {
    const s = slowSeriesForYear(2026)
    assert.equal(s.length, 365)
    assert.equal(s[0].date, '2026-01-01')
    assert.equal(s[364].date, '2026-12-31')
  })
  it('is empty outside the table', () => {
    assert.equal(slowSeriesForYear(1990).length, 0)
  })
})

describe('buildHouseGrid', () => {
  const grid = grid2026()
  const cell = (h: number) => grid.cells[h - 1]

  it('has twelve houses, in order, with their signs', () => {
    assert.equal(grid.basis, 'chart')
    assert.deepEqual(grid.cells.map((c) => c.house), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    assert.equal(cell(1).sign, 'Aries')
    assert.equal(cell(4).sign, 'Cancer')
  })

  it('follows Jupiter from Cancer (4th) into Leo (5th) at the end of June', () => {
    const j4 = cell(4).passages.find((p) => p.planet === 'Jupiter')
    const j5 = cell(5).passages.find((p) => p.planet === 'Jupiter')
    assert.ok(j4 && j5)
    assert.equal(j4.spans[0].from, '2026-01-01')
    assert.equal(j5.spans[j5.spans.length - 1].to, '2026-12-31')
    assert.ok(j4.spans[j4.spans.length - 1].to.startsWith('2026-06'), j4.spans[j4.spans.length - 1].to)
  })

  it('keeps Pluto in Aquarius (11th) all year', () => {
    const p = cell(11).passages.find((x) => x.planet === 'Pluto')
    assert.ok(p)
    assert.equal(p.days, 365)
    assert.ok(cell(11).reasons.includes('Pluto all year'))
  })

  it('places each 2026 eclipse in its house', () => {
    // Feb 17 Aquarius (11th), Mar 3 Virgo (6th), Aug 12 Leo (5th), Aug 28 Pisces (12th).
    assert.deepEqual(cell(11).eclipses.map((e) => e.date), ['2026-02-17'])
    assert.deepEqual(cell(6).eclipses.map((e) => e.date), ['2026-03-03'])
    assert.deepEqual(cell(5).eclipses.map((e) => e.date), ['2026-08-12'])
    assert.deepEqual(cell(12).eclipses.map((e) => e.date), ['2026-08-28'])
  })

  it('marks the profection houses (age 35 then 36 from a Mar 4 birthday)', () => {
    // Age 35 → 12th house, age 36 → 1st house.
    assert.equal(cell(12).profection?.to, '2026-03-03')
    assert.equal(cell(1).profection?.from, '2026-03-04')
  })

  it('puts natal planets in their houses without lighting the house on their own', () => {
    assert.deepEqual(cell(4).natal, ['Sun', 'Mercury'])
    const empty = grid.cells.find((c) => c.passages.length === 0 && c.eclipses.length === 0 && !c.profection)
    assert.ok(empty, 'expected at least one fallow house in 2026')
    assert.equal(empty.level, 'fallow')
    assert.equal(empty.score, 0)
    assert.match(empty.lead, /^Fallow this year/)
  })

  it('ranks a house with a slow planet and an eclipse above one with a passing visit', () => {
    assert.ok(cell(11).score > cell(10).score)
    assert.equal(cell(11).level, 'bright')
  })

  it('links the member’s goals through their area’s houses', () => {
    const g = grid2026(natal, [{ title: 'Finish the album', areaName: 'Creative Projects' }, { title: 'Pay off the card', areaName: 'Financial' }])
    const c5 = g.cells[4]
    assert.deepEqual(c5.areas.map((a) => a.slug), ['creative-projects'])
    assert.deepEqual(c5.areas[0].goals, ['Finish the album'])
    // Financial lives in 2, 8 and 11; its home house comes first.
    assert.equal(g.cells[1].areas[0].slug, 'financial')
    assert.equal(g.cells[0].areas.length, 0)
  })
})

describe('without a birth time', () => {
  const unknown: NatalChart = { ...natal, birthTimeUnknown: true }
  const grid = grid2026(unknown)

  it('counts houses from the Sun’s sign and says so', () => {
    assert.equal(grid.basis, 'solar')
    assert.equal(grid.cells[0].sign, 'Cancer')
    assert.deepEqual(grid.cells[0].natal.slice(0, 2), ['Sun', 'Mercury'])
  })

  it('leaves profections out, since they need the rising sign', () => {
    assert.ok(grid.cells.every((c) => c.profection === null))
  })

  it('uses whole signs from the Sun for transits', () => {
    // Pluto in Aquarius is the 8th sign from Cancer.
    assert.ok(grid.cells[7].passages.some((p) => p.planet === 'Pluto' && p.days === 365))
    assert.equal(houseLocator(unknown).houseOf(100), 1)
  })
})

describe('spanWords', () => {
  it('reads spans in plain words', () => {
    assert.equal(spanWords([{ from: '2026-01-01', to: '2026-12-31' }], 2026), 'all year')
    assert.equal(spanWords([{ from: '2026-01-01', to: '2026-06-29' }], 2026), 'until Jun 29')
    assert.equal(spanWords([{ from: '2026-06-30', to: '2026-12-31' }], 2026), 'from Jun 30')
    assert.equal(spanWords([{ from: '2026-03-04', to: '2026-09-02' }, { from: '2026-11-10', to: '2026-12-31' }], 2026), 'Mar 4 – Sep 2, and from Nov 10')
  })
})

describe('levelFor', () => {
  it('groups scores into four levels', () => {
    assert.deepEqual([0, 0.5, 2, 5].map(levelFor), ['fallow', 'stirring', 'lit', 'bright'])
  })
})

describe('areaHouseCells', () => {
  const grid = grid2026()
  it('returns an area’s houses in its own order, home house first', () => {
    assert.deepEqual(areaHouseCells(grid, 'Relationships').map((c) => c.house), [7, 5, 8])
    assert.deepEqual(areaHouseCells(grid, 'work-career').map((c) => c.house), [10, 6, 2])
  })
  it('is empty for an area of the member’s own making', () => {
    assert.deepEqual(areaHouseCells(grid, 'Learning Portuguese'), [])
  })
})
