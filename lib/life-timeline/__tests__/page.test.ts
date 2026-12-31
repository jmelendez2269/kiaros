import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { loadPaged, PAGE_CAP, PAGE_SIZE } from '../page'

describe('loadPaged', () => {
  it('walks past the 1000-row cap with a stable range', async () => {
    const all = Array.from({ length: 1005 }, (_, i) => ({ id: i, day: `2020-01-${String((i % 28) + 1).padStart(2, '0')}` }))
    const calls: Array<[number, number]> = []
    const result = await loadPaged(async (from, to) => {
      calls.push([from, to])
      return { data: all.slice(from, to + 1), error: null }
    })
    assert.equal(result.error, false)
    assert.equal(result.truncated, false)
    assert.equal(result.rows.length, 1005)
    assert.deepEqual(calls, [
      [0, PAGE_SIZE - 1],
      [PAGE_SIZE, PAGE_SIZE * 2 - 1],
    ])
  })

  it('stops on a query error', async () => {
    const result = await loadPaged(async () => ({ data: null, error: { message: 'nope' } }))
    assert.equal(result.error, true)
    assert.equal(result.rows.length, 0)
  })

  it('marks a truncated read when the page cap is reached', async () => {
    const result = await loadPaged(async (from, to) => {
      const size = to - from + 1
      return { data: Array.from({ length: size }, (_, i) => from + i), error: null }
    })
    assert.equal(result.truncated, true)
    assert.equal(result.rows.length, PAGE_CAP)
  })
})
