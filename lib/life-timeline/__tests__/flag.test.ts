import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { isLifeTimelineEnabled } from '../flag'

describe('isLifeTimelineEnabled', () => {
  it('defaults on when the flag is unset', () => {
    assert.equal(isLifeTimelineEnabled(undefined), true)
    assert.equal(isLifeTimelineEnabled(''), true)
  })
  it('treats false as the kill switch', () => {
    assert.equal(isLifeTimelineEnabled('false'), false)
    assert.equal(isLifeTimelineEnabled('0'), false)
    assert.equal(isLifeTimelineEnabled('off'), false)
  })
  it('stays on for explicit truthy values', () => {
    assert.equal(isLifeTimelineEnabled('true'), true)
    assert.equal(isLifeTimelineEnabled('1'), true)
  })
})
