import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseTimelineQuery } from '../query'

describe('parseTimelineQuery', () => {
  it('accepts a date and a zoom', () => {
    const parsed = parseTimelineQuery({ date: '2019-06-15', zoom: 'years' })
    assert.equal(parsed.ok, true)
    if (parsed.ok) {
      assert.equal(parsed.data.date, '2019-06-15')
      assert.equal(parsed.data.zoom, 'years')
    }
  })
  it('keeps the years deep link query used by other features', () => {
    const parsed = parseTimelineQuery({ date: '2019-06-15', zoom: 'years' })
    assert.equal(parsed.ok, true)
    if (parsed.ok) {
      assert.deepEqual(parsed.data, { date: '2019-06-15', zoom: 'years' })
    }
  })
  it('rejects a reversed range', () => {
    const parsed = parseTimelineQuery({ from: '2020-01-02', to: '2020-01-01' })
    assert.equal(parsed.ok, false)
  })
  it('rejects a malformed date', () => {
    const parsed = parseTimelineQuery({ date: '2019-13-01' })
    assert.equal(parsed.ok, false)
  })
})
