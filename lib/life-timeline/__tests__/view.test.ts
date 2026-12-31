import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { daysBetween } from '../dates'
import { resolveDetailRange, transitDetailWindow, windowForZoom, ZOOM_SPAN_DAYS } from '../view'

describe('resolveDetailRange', () => {
  it('keeps a decade window around the selected date instead of capping twelve years from the start', () => {
    const date = '2019-06-15'
    const decade = windowForZoom(date, 'decades', '1991-05-15', '2056-12-31')
    assert.ok(daysBetween(decade.from, decade.to) > 366 * 12)
    const range = resolveDetailRange({
      from: decade.from,
      to: decade.to,
      date,
      zoom: 'decades',
      horizonFrom: '1991-05-15',
      horizonTo: '2056-12-31',
    })
    assert.equal(range.date, date)
    assert.ok(range.from <= date && date <= range.to)
    assert.equal(range.from, decade.from)
    assert.equal(range.to, decade.to)
    assert.ok(daysBetween(range.from, range.to) >= ZOOM_SPAN_DAYS.decades - 2)
  })

  it('covers the selected date when a stale from/to would leave it out', () => {
    const range = resolveDetailRange({
      from: '2006-01-01',
      to: '2018-01-01',
      date: '2019-06-15',
      zoom: 'decades',
      horizonFrom: '1991-05-15',
      horizonTo: '2056-12-31',
    })
    assert.ok(range.from <= '2019-06-15' && '2019-06-15' <= range.to)
  })

  it('opens a years deep link on the given date', () => {
    const range = resolveDetailRange({
      date: '2019-06-15',
      zoom: 'years',
      horizonFrom: '1991-05-15',
      horizonTo: '2056-12-31',
    })
    assert.equal(range.date, '2019-06-15')
    assert.ok(range.from <= '2019-06-15' && '2019-06-15' <= range.to)
    assert.ok(daysBetween(range.from, range.to) >= ZOOM_SPAN_DAYS.years - 2)
  })
})

describe('transitDetailWindow', () => {
  it('samples the whole span when it is short', () => {
    const window = transitDetailWindow('2019-06-15', '2019-01-01', '2019-12-31')
    assert.equal(window.partial, false)
    assert.equal(window.from, '2019-01-01')
    assert.equal(window.to, '2019-12-31')
  })

  it('centres finer transit detail on the selected date across a decade span', () => {
    const decade = windowForZoom('2019-06-15', 'decades', '1991-05-15', '2056-12-31')
    const window = transitDetailWindow('2019-06-15', decade.from, decade.to)
    assert.equal(window.partial, true)
    assert.ok(window.from <= '2019-06-15' && '2019-06-15' <= window.to)
    assert.ok(daysBetween(window.from, window.to) <= 400)
    assert.ok(window.from > decade.from || window.to < decade.to)
  })
})
