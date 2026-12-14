/**
 * The houses line on Today's Sky now card.
 * Run: npx tsx --test lib/today/__tests__/sky-houses.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { NatalChart } from '@/types/blueprint'
import { skyHouses } from '../sky-houses'

const pos = (longitude: number) => ({ longitude, sign: 'Aries' as const, degree: longitude % 30, house: 1 })
/** Rising Aries, whole signs. */
const natal: NatalChart = {
  sun: pos(100), moon: pos(200), mercury: pos(110), venus: pos(318), mars: pos(310),
  jupiter: pos(20), saturn: pos(250), uranus: pos(280), neptune: pos(290), pluto: pos(230),
  rising: 'Aries', birthTimeUnknown: false, houseSystem: 'whole_sign', ascendantLongitude: 5, midheavenLongitude: 275,
}

describe('skyHouses', () => {
  it('places the Moon by the sign Today shows, and Jupiter and Saturn by longitude', () => {
    // Moon in Leo → 5th. Jupiter at 5° Leo (125°) → 5th. Saturn at 2° Aries → 1st.
    const got = skyHouses({ chart: natal, moonSign: 'Leo', jupiterLon: 125, saturnLon: 2 })
    assert.deepEqual(got, {
      moon: { house: 5, ordinal: '5th', label: 'Creativity & joy' },
      year: [
        { planet: 'Jupiter', house: 5, ordinal: '5th' },
        { planet: 'Saturn', house: 1, ordinal: '1st' },
      ],
    })
  })

  it('counts from a different rising sign', () => {
    const got = skyHouses({ chart: { ...natal, rising: 'Scorpio' }, moonSign: 'Leo', jupiterLon: 125, saturnLon: 2 })
    assert.equal(got?.moon.ordinal, '10th')
    assert.equal(got?.year[1].ordinal, '6th')
  })

  it('says nothing without a birth time', () => {
    assert.equal(skyHouses({ chart: { ...natal, birthTimeUnknown: true }, moonSign: 'Leo', jupiterLon: 125, saturnLon: 2 }), null)
  })
})
