import test from 'node:test'
import assert from 'node:assert/strict'
import { getDailyLongitudesForDate } from '../ephemeris/astronomia-adapter'
import { daySky } from '../forecasts/day-sky'
import { buildAspectKey } from '../journal/intelligence'
import { returningSky } from './returning-sky'

const hit = {
  date: '2026-12-18', planet: 'Mars', aspect: 'square', natalPlanet: 'Venus',
  natalLongitude: 0, transitLongitude: 90, applying: true, orb: 0,
} as const
const stamp = {
  entry_date: '2026-11-30', journal_entry_id: 'prior',
  aspect_key: buildAspectKey(hit), natal_longitude: 0,
}
const sky = getDailyLongitudesForDate(hit.date)
const gap = (date: string) => ({ ...sky, mars: date === '2026-12-11' ? 96 : 90 })

test('a long gap in writing and an angle still within orb do not establish a return', () => {
  assert.equal(returningSky([hit], [stamp], () => ({ ...sky, mars: 95 })), undefined)
})

test('selects the latest recorded match before a confirmed break, ignoring the current pass', () => {
  const result = returningSky([hit], [
    { ...stamp, entry_date: '2026-12-17' }, stamp,
    { ...stamp, entry_date: '2026-12-05', journal_entry_id: 'last' },
  ], gap)
  assert.equal(result?.stamp.journal_entry_id, 'last')
})

test('ignores missing or changed chart positions and different aspects', () => {
  assert.equal(returningSky([hit], [
    { ...stamp, natal_longitude: null },
    { ...stamp, natal_longitude: 8 },
    { ...stamp, aspect_key: 'Mars:trine:Venus' },
  ], gap), undefined)
})

test('real daily sky detects a repeat after a year', () => {
  const profile = {
    id: 'fixture', birth_date: '1990-04-12', birth_time: '14:30', birth_tz: 'America/Los_Angeles',
    birth_lat: 45.5152, birth_lng: -122.6784, house_system: null, birth_time_unknown: false, natal_chart: null,
  }
  const prior = daySky(profile, '2025-12-18')!
  const today = daySky(profile, hit.date)!
  const rows = prior.transits.filter(t => t.planet === 'Sun').map(t => ({
    ...stamp, entry_date: t.date, aspect_key: buildAspectKey(t), natal_longitude: t.natalLongitude,
  }))
  assert.equal(returningSky(today.transits, rows)?.hit.planet, 'Sun')
})
