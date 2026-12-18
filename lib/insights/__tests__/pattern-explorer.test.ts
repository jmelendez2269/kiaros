import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classify, calendarFile, nextWindow, findRecords, type RecordCard } from '../pattern-explorer'
test('next return skips an active window and crosses the year', () => {
  const match = (day: string) => day <= '2026-12-31' || day === '2027-01-05'
  assert.equal(nextWindow('2026-12-29', match), '2027-01-05')
  assert.equal(nextWindow('2026-12-29', match, 5), null)
})
test('all-day calendar export keeps the title on one line and reminders opt in', () => {
  const p = {
    id: 'p',
    type: 'lunar_sign',
    key: 'Pisces',
    next: '2026-12-31',
    active: false,
    count: 4,
    voice: null,
    pending: false,
    reading: '',
  }
  const stamp = new Date('2026-12-15T13:20:00Z')
  assert.match(calendarFile(p, true, stamp), /DTEND;VALUE=DATE:20270101/)
  assert.match(calendarFile(p, true, stamp), /TRIGGER:-P1D/)
  assert.doesNotMatch(calendarFile(p, false, stamp), /VALARM/)
  assert.equal(calendarFile({ ...p, next: null }, true, stamp), '')
})
test('questions return related words and high-energy scores exclude low days', () => {
  const row: RecordCard = {
    id: 'a',
    source: 'Journal',
    day: '2026-12-01',
    title: 'I declined a second deadline',
    excerpt: '',
    sky: 'Moon in Pisces',
    mood: null,
    energy: 1,
    themes: classify('I declined a second deadline'),
    patterns: [],
  }
  const records = [row, { ...row, id: 'b', title: 'Studio day', energy: 5, themes: classify('Studio day') }]
  assert.deepEqual(
    findRecords(records, 'When did I set boundaries?').map((r) => r.id),
    ['a'],
  )
  assert.deepEqual(
    findRecords(records, 'When was I creative?').map((r) => r.id),
    ['b'],
  )
  assert.deepEqual(
    findRecords(records, 'High energy').map((r) => r.id),
    ['b'],
  )
  assert.equal(findRecords(records, 'Pisces').length, 2)
  assert.equal(findRecords(records, 'gardening').length, 0)
  const previous = { ...row, id: 'earlier', day: '2026-11-01', mood: 'relieved' }
  assert.deepEqual(findRecords([{ ...row, mood: 'relieved' }, previous], 'When did I feel this way?'), [
    previous,
  ])
})
