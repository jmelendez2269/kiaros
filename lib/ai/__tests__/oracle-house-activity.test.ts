/**
 * The year by house in Stelloquy's context.
 * Run: npx tsx --test lib/ai/__tests__/oracle-house-activity.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { NatalChart } from '@/types/blueprint'
import type { Tables } from '@/types/database'
import type { LoadedBlueprint } from '@/lib/blueprint/load'
import { houseGridForStelloquy } from '@/lib/blueprint/house-grid-for-stelloquy'
import { buildOracleSystemPromptSegments, type OraclePromptContext } from '../oracle-system-prompt'

const pos = (longitude: number) => ({ longitude, sign: 'Aries' as const, degree: longitude % 30, house: 1 })
/** Rising Aries, whole signs. */
const natal: NatalChart = {
  sun: pos(100), moon: pos(200), mercury: pos(110), venus: pos(318), mars: pos(310),
  jupiter: pos(20), saturn: pos(250), uranus: pos(280), neptune: pos(290), pluto: pos(230),
  rising: 'Aries', birthTimeUnknown: false, houseSystem: 'whole_sign', ascendantLongitude: 5, midheavenLongitude: 275,
}

function blueprint(access: 'full' | 'partial' | 'none' = 'full'): LoadedBlueprint {
  return {
    access: { access, windowEnd: null, windowStart: null },
    blueprint: { yearTheme: 'A year of roots', yearSummary: '', quarters: [], months: [], weeks: [], pushPeriods: [], restPeriods: [] },
    blueprintId: 'bp-1',
    houseSystem: 'whole_sign',
    planYear: 2026,
    pushRestArc: null,
    tradition: null,
  } as unknown as LoadedBlueprint
}

function ctx(houseGrid: OraclePromptContext['houseGrid'], chart: NatalChart = natal): OraclePromptContext {
  return {
    profile: { natal_chart: chart, year_vision: null, word_of_year: null, study_focus: null } as unknown as Tables<'user_profiles'>,
    ephemeris: null,
    blueprint: null,
    goalCategories: [],
    areaGoals: [],
    curriculumPlans: [],
    curriculumSessions: [],
    dailyLogs: [],
    journalEntries: [],
    oracleCaptures: [],
    patternInsights: [],
    quarterlyReviews: [],
    planItems: [],
    today: '2026-12-14',
    houseGrid,
  }
}

const goals = [{ title: 'Finish the album', areaName: 'Creative Projects' }]

describe('houseGridForStelloquy', () => {
  it('builds the plan year’s grid with full access', () => {
    const grid = houseGridForStelloquy({ natalChart: natal, birthDate: '1990-03-04', blueprint: blueprint(), goals })
    assert.equal(grid?.year, 2026)
    assert.equal(grid?.cells.length, 12)
  })
  it('leaves it out without full access, a Blueprint or a chart', () => {
    assert.equal(houseGridForStelloquy({ natalChart: natal, birthDate: null, blueprint: blueprint('partial'), goals }), null)
    assert.equal(houseGridForStelloquy({ natalChart: natal, birthDate: null, blueprint: null, goals }), null)
    assert.equal(houseGridForStelloquy({ natalChart: null, birthDate: null, blueprint: blueprint(), goals }), null)
  })
})

describe('the house activity layer', () => {
  const grid = houseGridForStelloquy({ natalChart: natal, birthDate: '1990-03-04', blueprint: blueprint(), goals })
  const { cached, dynamic } = buildOracleSystemPromptSegments(ctx(grid))

  it('sits in the cached part of the prompt', () => {
    assert.ok(cached?.includes('## 2026 by House (calculated)'))
    assert.ok(!dynamic.includes('by House (calculated)'))
  })

  it('lists active houses strongest first, with dates, the Lord of the Year and goals', () => {
    const layer = cached!.slice(cached!.indexOf('## 2026 by House'))
    // The 1st (Saturn, Neptune and the profection year) outranks the 11th (Pluto and an eclipse).
    assert.ok(layer.indexOf('- 1st house (Aries)') < layer.indexOf('- 11th house (Aquarius)'))
    assert.match(layer, /- 1st house \(Aries\): identity, vitality and self-definition\. Bright\. Moving through: Saturn from Feb 14; Profection year from Mar 4; Neptune from Jan 27\. Lord of the Year: Mars\./)
    assert.match(layer, /Pluto all year; Solar eclipse Feb 17/)
    assert.match(layer, /The member's goals in this house: Creative Projects \("Finish the album"\)/)
  })

  it('names the fallow houses and how to speak about them', () => {
    assert.match(cached!, /Fallow houses \(nothing slow passing through this year\): 7th \(partnership, collaboration and mutuality\); 8th/)
    assert.match(cached!, /A fallow house is resting, not lacking/)
    assert.match(cached!, /Whole-sign houses from the member's rising sign/)
  })

  it('says when the houses are solar', () => {
    const unknown = { ...natal, birthTimeUnknown: true }
    const solar = houseGridForStelloquy({ natalChart: unknown, birthDate: null, blueprint: blueprint(), goals: [] })
    const { cached: c } = buildOracleSystemPromptSegments(ctx(solar, unknown))
    assert.match(c!, /Solar houses, counted from the Sun's sign/)
    assert.ok(!c!.includes('Lord of the Year'))
  })

  it('is left out when there is no grid', () => {
    const { cached: c } = buildOracleSystemPromptSegments(ctx(null))
    assert.ok(!c!.includes('by House (calculated)'))
  })
})
