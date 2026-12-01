/**
 * Year threshold invitation rules.
 * Run: npx tsx --test lib/threshold/__tests__/state.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanIntention,
  inCrossingSeason,
  invitationPhase,
  shouldSendToThreshold,
  thresholdInvitation,
  todayInNewYork,
  type ThresholdStateInput,
} from '@/lib/threshold/state'

const base: ThresholdStateInput = {
  currentPlannerYear: 2027,
  hasAccessToCurrentYear: true,
  thresholdCompleted: false,
  hadPriorYearBlueprint: true,
  hasCurrentYearBlueprint: false,
  todayET: '2026-12-01',
}

describe('thresholdInvitation', () => {
  it('invites a returning member with no new-year Blueprint, as pending', () => {
    assert.deepEqual(thresholdInvitation(base), { planYear: 2027, priorYear: 2026, pending: true })
  })

  it('invites a member whose new-year Blueprint was already built, not pending', () => {
    assert.deepEqual(thresholdInvitation({ ...base, hasCurrentYearBlueprint: true }), { planYear: 2027, priorYear: 2026, pending: false })
  })

  it('stops inviting a member with a Blueprint after January', () => {
    assert.equal(thresholdInvitation({ ...base, hasCurrentYearBlueprint: true, todayET: '2027-02-01' }), null)
    assert.ok(thresholdInvitation({ ...base, hasCurrentYearBlueprint: true, todayET: '2027-01-31' }))
  })

  it('keeps inviting a member still waiting on a Blueprint after January', () => {
    assert.ok(thresholdInvitation({ ...base, todayET: '2027-03-10' })?.pending)
  })

  it('does not invite once the threshold is done', () => {
    assert.equal(thresholdInvitation({ ...base, thresholdCompleted: true }), null)
  })

  it('does not invite a new member with no closing year', () => {
    assert.equal(thresholdInvitation({ ...base, hadPriorYearBlueprint: false }), null)
  })

  it('does not invite a member without access to the new year', () => {
    assert.equal(thresholdInvitation({ ...base, hasAccessToCurrentYear: false }), null)
  })
})

describe('shouldSendToThreshold', () => {
  it('leaves a pending member on Today in December', () => {
    assert.equal(shouldSendToThreshold(thresholdInvitation(base), '2026-12-15'), false)
  })

  it('sends a pending member to the threshold once the calendar year turns', () => {
    assert.equal(shouldSendToThreshold(thresholdInvitation(base), '2027-01-01'), true)
  })

  it('never sends a member whose Blueprint exists', () => {
    const invitation = thresholdInvitation({ ...base, hasCurrentYearBlueprint: true, todayET: '2027-01-05' })
    assert.equal(shouldSendToThreshold(invitation, '2027-01-05'), false)
    assert.equal(shouldSendToThreshold(null, '2027-01-05'), false)
  })
})

describe('helpers', () => {
  it('reads the New York date across the Dec 1 roll', () => {
    assert.equal(todayInNewYork(new Date('2026-12-01T04:30:00Z')), '2026-11-30')
    assert.equal(todayInNewYork(new Date('2026-12-01T05:30:00Z')), '2026-12-01')
  })

  it('turns blank intentions into null', () => {
    assert.equal(cleanIntention('  '), null)
    assert.equal(cleanIntention(undefined), null)
    assert.equal(cleanIntention(' Root '), 'Root')
  })
})

describe('invitation phases', () => {
  it('is closing in December and open from Jan 1', () => {
    assert.equal(invitationPhase(2027, '2026-12-01'), 'closing')
    assert.equal(invitationPhase(2027, '2026-12-31'), 'closing')
    assert.equal(invitationPhase(2027, '2027-01-01'), 'open')
  })

  it('crossing season runs Dec 1 through Jan 31', () => {
    assert.equal(inCrossingSeason(2027, '2026-12-01'), true)
    assert.equal(inCrossingSeason(2027, '2027-01-31'), true)
    assert.equal(inCrossingSeason(2027, '2027-02-01'), false)
    assert.equal(inCrossingSeason(2027, '2027-07-15'), false)
  })
})
