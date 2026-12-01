/**
 * What course and lesson generation read about the learner's chart and year.
 * Run: npx tsx --test lib/curriculum/__tests__/learner-context.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { NatalChart } from '@/types/blueprint'
import { courseYearText, learningChartText, sessionDayText, signOnHouse } from '../learner-context'

const pos = (sign: NatalChart['sun']['sign'], house: number) => ({ longitude: 0, sign, degree: 0, house })
const natal = {
  sun: pos('Leo', 5), moon: pos('Pisces', 12), mercury: pos('Virgo', 6), venus: pos('Leo', 5), mars: pos('Aries', 1),
  jupiter: pos('Taurus', 2), saturn: pos('Capricorn', 10), uranus: pos('Capricorn', 10), neptune: pos('Capricorn', 10), pluto: pos('Scorpio', 8),
  rising: 'Aries', birthTimeUnknown: false, houseSystem: 'whole_sign',
} as NatalChart

describe('learningChartText', () => {
  it('names Mercury and the 3rd and 9th house signs from the rising sign', () => {
    assert.equal(signOnHouse('Aries', 3), 'Gemini')
    assert.equal(signOnHouse('Capricorn', 9), 'Virgo')
    const text = learningChartText(natal)!
    assert.match(text, /Mercury in Virgo, 6th house/)
    assert.match(text, /3rd house .* in Gemini/)
    assert.match(text, /9th house .* in Sagittarius/)
  })

  it('leaves the houses out when the birth time is unknown, and is null without a chart', () => {
    const text = learningChartText({ ...natal, birthTimeUnknown: true })!
    assert.doesNotMatch(text, /house/)
    assert.equal(learningChartText(null), null)
  })
})

describe('courseYearText', () => {
  it('lists the quarters, the weeks by energy, the rest weeks and Mercury retrogrades', () => {
    const text = courseYearText({
      from: '2027-01-04', to: '2027-02-28',
      quarters: [{ quarter: 1, theme: 'Rooting', intention: 'Build slowly' }],
      energyWeeks: [
        { startDate: '2027-01-04', endDate: '2027-01-10', energyType: 'push' },
        { startDate: '2027-01-11', endDate: '2027-01-17', energyType: 'rest' },
      ],
      mercuryRetrograde: [{ start: '2027-02-09', end: '2027-03-03' }],
    })!
    assert.match(text, /Q1: Rooting/)
    assert.match(text, /1 push, 1 rest/)
    assert.match(text, /Rest weeks begin: Jan 11/)
    assert.match(text, /Mercury retrograde Feb 9 – Mar 3/)
  })

  it('is null with nothing to say', () => {
    assert.equal(courseYearText({ from: '2027-01-04', to: '2027-02-28', quarters: [], energyWeeks: [], mercuryRetrograde: [] }), null)
  })
})

describe('sessionDayText', () => {
  it('reads the Moon, Mercury and the Blueprint week', () => {
    const text = sessionDayText({ date: '2027-01-12', moonPhase: 'waxing-crescent', moonSign: 'Aquarius', mercuryRetrograde: true, week: { theme: 'Quiet roots', energyType: 'rest' } })
    assert.match(text, /Moon is waxing crescent in Aquarius/)
    assert.match(text, /Mercury is retrograde/)
    assert.match(text, /"Quiet roots", a rest week/)
  })
})
