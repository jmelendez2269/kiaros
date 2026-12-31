import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PUBLIC_ROUTE_PATTERNS } from '@/lib/marketing/public-routes'
import { isCalendarFeedEnabled } from './flag'
import { buildCalendarIcs, escapeIcsText, foldIcsLine } from './ics'
import { alarmUidsFor, collectFeedEvents } from './events'
import { hashFeedToken, newFeedToken } from './token'
import { feedUrls, localDateFromUtc, parseFeedToken } from './model'
import type { SkyCycle } from '@/lib/sky-cycles/types'
import type { MoonPhaseEvent, WeekBlueprint } from '@/types/blueprint'

test('flag stays off unless set', () => {
  assert.equal(isCalendarFeedEnabled(undefined), false)
  assert.equal(isCalendarFeedEnabled(''), false)
  assert.equal(isCalendarFeedEnabled('false'), false)
  assert.equal(isCalendarFeedEnabled('true'), true)
})

test('only the sessionless feed path is public', () => {
  assert.ok(PUBLIC_ROUTE_PATTERNS.includes('/api/calendar-feed/(.*)'))
  assert.equal(PUBLIC_ROUTE_PATTERNS.includes('/year/subscribe'), false)
  assert.equal(PUBLIC_ROUTE_PATTERNS.some((p) => p.startsWith('/year')), false)
})

test('tokens hash and parse', () => {
  const token = newFeedToken()
  assert.ok(parseFeedToken(token))
  assert.equal(parseFeedToken(`${token}.ics`), token)
  assert.equal(parseFeedToken('short'), null)
  assert.equal(hashFeedToken(token).length, 64)
  assert.notEqual(hashFeedToken(token), token)
})

test('local moon dates follow the member time zone', () => {
  assert.equal(localDateFromUtc('2026-12-31', '03:00', 'America/New_York'), '2026-12-30')
  assert.equal(localDateFromUtc('2026-12-31', '03:00', 'UTC'), '2026-12-31')
})

test('ics escaping, folding, CRLF and stable uids', () => {
  assert.equal(escapeIcsText('a;b,c\\d\n e'), 'a\\;b\\,c\\\\d\\n e')
  const long = 'SUMMARY:' + 'é'.repeat(80)
  const folded = foldIcsLine(long)
  assert.ok(folded.includes('\r\n '))
  for (const line of folded.split('\r\n')) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, line)
  }

  const ics = buildCalendarIcs({
    events: [{
      uid: 'moon-full-2026-12-30@kairos',
      kind: 'moon',
      startDate: '2026-12-30',
      endDate: '2026-12-30',
      summary: 'Full moon in Cancer, with a comma',
      description: 'Kairos calculated this date from the sky.',
      significance: 1,
    }],
    alarmUids: new Set(['moon-full-2026-12-30@kairos']),
    timeZone: 'America/New_York',
    stamp: new Date('2026-12-30T17:00:00Z'),
  })
  assert.ok(ics.includes('\r\n'))
  assert.equal(ics.includes('\n') && !ics.includes('\r\n'), false)
  assert.match(ics, /UID:moon-full-2026-12-30@kairos/)
  assert.match(ics, /DTSTART;VALUE=DATE:20261230/)
  assert.match(ics, /DTEND;VALUE=DATE:20261231/)
  assert.match(ics, /X-WR-TIMEZONE:America\/New_York/)
  assert.match(ics, /BEGIN:VALARM/)
  assert.match(ics, /TRIGGER:-P1D/)
  assert.match(ics, /SUMMARY:Full moon in Cancer\\, with a comma/)
  assert.equal(ics.includes('journal'), false)
})

test('layers, rest weeks, planner titles and reminder cap', () => {
  const personal: SkyCycle[] = [{
    id: 'personal:Saturn:square:Sun:2026-12-01',
    kind: 'personal_transit',
    scope: 'personal',
    title: 'Saturn squares your Sun',
    subtitle: 'in Pisces',
    startDate: '2026-12-01',
    endDate: '2027-01-15',
    headsUpDays: 7,
    keyDates: ['2026-12-20'],
    planet: 'Saturn',
    familyKey: 'personal:Saturn:square:Sun',
  }]
  const collective: SkyCycle[] = [{
    id: 'eclipse:2026-12-20',
    kind: 'eclipse',
    scope: 'collective',
    title: 'Eclipse season',
    subtitle: 'Solar eclipse',
    startDate: '2026-12-20',
    endDate: '2027-01-10',
    headsUpDays: 7,
    keyDates: ['2026-12-20', '2027-01-03'],
    eclipseType: 'solar',
    sign: 'Sagittarius',
    familyKey: 'eclipse',
  }, {
    id: 'retrograde:Mercury:2026-11-09',
    kind: 'retrograde',
    scope: 'collective',
    title: 'Mercury retrograde',
    subtitle: 'in Sagittarius',
    startDate: '2026-12-09',
    endDate: '2026-12-29',
    headsUpDays: 7,
    keyDates: ['2026-12-09', '2026-12-29'],
    planet: 'Mercury',
    familyKey: 'retrograde:Mercury',
  }]
  const moons: MoonPhaseEvent[] = [
    { date: '2026-12-20', time: '01:00', phase: 'full', sign: 'Gemini', longitude: 70 },
    { date: '2026-12-27', time: '12:00', phase: 'first-quarter', sign: 'Aries', longitude: 10 },
  ]
  const weeks: WeekBlueprint[] = [{
    weekNumber: 51,
    startDate: '2026-12-14',
    endDate: '2026-12-20',
    theme: 'Quiet roots',
    intentions: [],
    energyType: 'rest',
    cosmicContext: '',
    goalCategoryFocus: [],
  }]

  const events = collectFeedEvents({
    settings: {
      include_personal_transits: true,
      include_moons: true,
      include_eclipses_stations: true,
      include_rest_weeks: true,
      include_planner_items: true,
    },
    timeZone: 'America/New_York',
    from: '2026-12-01',
    to: '2027-01-31',
    collective,
    personal,
    moons,
    weeks,
    restPeriods: [],
    plannerItems: [{ id: 'p1', item_date: '2026-12-30', title: 'Call the landlord', start_minute: null }],
    stationDay: (_planet, keyDate) => keyDate,
  })

  assert.ok(events.some((e) => e.kind === 'personal_transit'))
  assert.ok(events.some((e) => e.kind === 'moon' && e.summary.startsWith('Full moon')))
  assert.equal(events.some((e) => e.summary.includes('first')), false)
  assert.ok(events.some((e) => e.kind === 'eclipse'))
  assert.ok(events.some((e) => e.kind === 'station'))
  assert.ok(events.some((e) => e.kind === 'rest_week' && e.summary.includes('Quiet roots')))
  assert.ok(events.some((e) => e.kind === 'planner' && e.summary === 'Call the landlord'))
  assert.equal(events.some((e) => /journal/i.test(e.summary + e.description)), false)

  const alarms = alarmUidsFor(events, true)
  const december = events.filter((e) => e.startDate.startsWith('2026-12') && alarms.has(e.uid))
  assert.ok(december.length <= 2)
  assert.ok(december.every((e) => e.significance > 0))
  assert.equal(alarmUidsFor(events, false).size, 0)
})

test('subscribe links', () => {
  const urls = feedUrls('https://example.com', 'abc')
  assert.equal(urls.https, 'https://example.com/api/calendar-feed/abc')
  assert.equal(urls.webcal, 'webcal://example.com/api/calendar-feed/abc')
  assert.match(urls.google, /calendar\.google\.com/)
})
