import test from 'node:test'
import assert from 'node:assert/strict'
import { ZODIAC_SIGNS, type NatalChart } from '@/types/blueprint'
import { validateFunnelEvent } from '@/lib/analytics/funnel-events'
import { deriveAstrologicalYearWord, profectionYearWord } from '@/lib/astrology/year-word'
import { getDailyLongitudes, lonToSign, msToJDE } from '@/lib/ephemeris/astronomia-adapter'
import { fieldNotesInitialUtm, isFieldNotesSignupSource } from './field-notes-source'
import { PUBLIC_ROUTE_PATTERNS } from './public-routes'
import {
  MARS_2027, NOTE_MAX, fitNote, buildSlowStartCard, isSlowStartSeason, parseAge,
  profectionHouseForAge, slowStartCalendar, slowStartShareSvg,
} from './slow-start'

const words = Array.from({ length: 12 }, (_, i) => profectionYearWord(i + 1))
const DAY = 86_400_000
const mars = (ms: number) => getDailyLongitudes(msToJDE(ms)).mars
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`)
const moving = (ms: number) => Math.sign(mars(ms + DAY / 4) - mars(ms))

test('the fixed Mars dates match the ephemeris', () => {
  const start = noon(MARS_2027.stationsRetrograde)
  assert.equal(moving(start - DAY), 1)
  assert.equal(moving(start + DAY), -1)
  assert.equal(lonToSign(mars(start)), MARS_2027.startSign)

  const ingress = noon(MARS_2027.entersLeo)
  assert.equal(lonToSign(mars(ingress - DAY)), MARS_2027.startSign)
  assert.equal(lonToSign(mars(ingress + DAY)), MARS_2027.endSign)

  const end = noon(MARS_2027.stationsDirect)
  assert.equal(moving(end - DAY), -1)
  assert.equal(moving(end + DAY), 1)
  assert.equal(lonToSign(mars(end)), MARS_2027.endSign)

  for (const date of ['2024-12-10', '2025-01-04']) {
    assert.equal(moving(noon(date)), -1)
    assert.equal(lonToSign(mars(noon(date))), 'Leo')
  }
})

test('every sign gets its own pair of houses', () => {
  const virgoHouse = [6, 5, 4, 3, 2, 1, 12, 11, 10, 9, 8, 7]
  ZODIAC_SIGNS.forEach((sign, i) => {
    const card = buildSlowStartCard({ sign, basis: 'rising', age: 30 }, words)
    const [first, second] = card.stretches
    assert.equal(first.house, virgoHouse[i], sign)
    assert.equal(second.house, virgoHouse[i] === 1 ? 12 : virgoHouse[i] - 1, sign)
    assert.ok(first.area && first.prompt && second.area && second.prompt)
    assert.equal(card.signLabel, `${sign} rising`)
  })
})

test('age maps to the same word and sign the app uses', () => {
  for (let age = 13; age <= 110; age++) {
    const sign = ZODIAC_SIGNS[age % 12]
    const natalChart = { rising: sign, houseSystem: 'whole_sign' } as NatalChart
    // A birthday far in the past on January 1 keeps the age fixed for any reference date in 2090.
    const expected = deriveAstrologicalYearWord({ birthDate: `${2090 - age}-01-01`, natalChart, planYear: 2090 })
    const { year } = buildSlowStartCard({ sign, basis: 'rising', age }, words)
    assert.equal(year.house, profectionHouseForAge(age))
    assert.equal(year.house, expected?.profectionHouse)
    assert.equal(year.word, expected?.word)
    assert.equal(year.sign, expected?.profectionSign)
    assert.ok(expected?.rationale.includes(year.theme))
  }
  assert.equal(profectionHouseForAge(24), 1)
  assert.equal(profectionHouseForAge(35), 12)
})

test('only sensible ages are accepted', () => {
  assert.equal(parseAge(' 34 '), 34)
  for (const bad of ['', '12', '111', '3.5', '3e1', '-20', 'abc']) assert.equal(parseAge(bad), null, bad)
})

test('a Sun-based card says so', () => {
  const card = buildSlowStartCard({ sign: 'Leo', basis: 'sun', age: 30 }, words)
  assert.equal(card.signLabel, 'Leo Sun')
  assert.equal(card.year.sign, null)
  assert.match(slowStartShareSvg(card), /counted from the Sun sign/)
})

test('the share image keeps the age off and escapes the note', () => {
  const card = buildSlowStartCard({ sign: 'Scorpio', basis: 'rising', age: 47 }, words)
  assert.ok(!JSON.stringify(card).includes('47'))
  assert.doesNotMatch(slowStartShareSvg(card), /RETURNING TO/)
  const svg = slowStartShareSvg(card, 'Tea & <toast>\u0001')
  assert.match(svg, /Tea &amp; &lt;toast&gt;/)
  assert.ok(!svg.includes('\u0001'))
  for (const sign of ZODIAC_SIGNS) {
    const full = slowStartShareSvg(buildSlowStartCard({ sign, basis: 'sun', age: 40 }, words), 'WORD '.repeat(NOTE_MAX))
    const baselines = [...full.matchAll(/<text [^>]*y="(\d+)"/g)].map((m) => Number(m[1])).slice(0, -2)
    assert.ok(Math.max(...baselines) < 1705)
  }
})

test('long notes in any script fit their box', () => {
  for (const unit of ['🌙✨', 'W', 'word ', '日本語']) {
    const { lines, size, leading } = fitNote(unit.repeat(NOTE_MAX).slice(0, NOTE_MAX).trim(), 860, 250)
    assert.ok(lines.length * leading <= 250, unit)
    if (unit === '🌙✨') assert.ok(lines.every((line) => Array.from(line).length * size * 1.25 <= 860))
  }
})

test('the calendar file holds both stations', () => {
  const card = buildSlowStartCard({ sign: 'Aries', basis: 'rising', age: 30 }, words)
  const ics = slowStartCalendar(card, new Date('2027-01-01T10:00:00Z'))
  assert.match(ics, /DTSTART;VALUE=DATE:20270110\r\nDTEND;VALUE=DATE:20270111/)
  assert.match(ics, /DTSTART;VALUE=DATE:20270401\r\nDTEND;VALUE=DATE:20270402/)
  assert.match(ics, /DTSTAMP:20270101T100000Z/)
  assert.ok(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75))
})

test('the page is public, seasonal and counted', () => {
  assert.ok(PUBLIC_ROUTE_PATTERNS.includes('/slow-start(.*)'))
  assert.ok(isSlowStartSeason(new Date('2027-03-31T20:00:00Z')))
  assert.ok(!isSlowStartSeason(new Date('2027-04-01T12:00:00Z')))
  assert.ok(isFieldNotesSignupSource('slow_start'))
  assert.equal(fieldNotesInitialUtm('slow_start').utm_content, 'slow_start')
  const event = validateFunnelEvent({
    event_id: 'field_notes_submit:slow', event_name: 'field_notes_submit',
    anonymous_id: '8bbf44e8-67ea-4bf4-9e09-c51b20e9f85a', source: 'slow_start',
  })
  assert.equal(event.success, true)
})
