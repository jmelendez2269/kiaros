import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { consentFrom } from '@/lib/context/consent'
import { deriveNotes } from '../patterns'

describe('consentFrom', () => {
  it('defaults on when no row exists', () => {
    assert.deepEqual(consentFrom({ data: null, error: null }), {
      checkIns: true, plans: true, available: true, failed: false,
    })
  })
  it('treats a missing column as on', () => {
    assert.deepEqual(consentFrom({ data: null, error: { code: '42703' } }), {
      checkIns: true, plans: true, available: false, failed: false,
    })
    assert.equal(consentFrom({ data: null, error: { code: 'PGRST204' } }).checkIns, true)
  })
  it('fails closed on any other error', () => {
    assert.deepEqual(consentFrom({ data: null, error: { code: '57014' } }), {
      checkIns: false, plans: false, available: false, failed: true,
    })
  })
  it('honours an explicit off switch', () => {
    assert.equal(consentFrom({ data: { include_check_ins: false, include_plans: true }, error: null }).checkIns, false)
  })
})

describe('deriveNotes', () => {
  const checkIns = [
    { log_date: '2019-03-01', energy_level: 4, mood_tag: 'calm' },
    { log_date: '2019-03-02', energy_level: 2, mood_tag: 'calm' },
  ]
  const plans = [
    { item_date: '2019-03-01', title: 'Walk', completed_at: '2019-03-01T12:00:00Z' },
    { item_date: '2019-03-02', title: 'Call', completed_at: null },
  ]
  it('builds averages only with consent', () => {
    const open = deriveNotes({ checkIns, plans, allowCheckIns: true, allowPlans: true })
    assert.equal(open.checkIns?.days, 2)
    assert.equal(open.checkIns?.commonMood, 'calm')
    assert.equal(open.plans?.completed, 1)
    const closed = deriveNotes({ checkIns, plans, allowCheckIns: false, allowPlans: false })
    assert.equal(closed.checkIns, null)
    assert.equal(closed.plans, null)
  })
})
