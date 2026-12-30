/**
 * Year threshold invitation rules.
 * Run: npx tsx --test lib/threshold/__tests__/state.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanIntention,
  quietUntil,
  stillQuiet,
  thresholdStorageKeys,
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
    assert.deepEqual(thresholdInvitation(base), { planYear: 2027, priorYear: 2026, pending: true, access: 'covered' })
  })

  it('invites a member whose new-year Blueprint was already built, not pending', () => {
    assert.deepEqual(thresholdInvitation({ ...base, hasCurrentYearBlueprint: true }), { planYear: 2027, priorYear: 2026, pending: false, access: 'covered' })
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

  it('does not invite a member who never had planner access', () => {
    assert.equal(thresholdInvitation({ ...base, hasAccessToCurrentYear: false }), null)
  })

  it('invites a lapsed member to look back, through January only', () => {
    const lapsed = { ...base, hasAccessToCurrentYear: false, lapsed: true }
    assert.equal(thresholdInvitation(lapsed)?.access, 'lapsed')
    assert.equal(thresholdInvitation({ ...lapsed, todayET: '2027-01-31' })?.access, 'lapsed')
    assert.equal(thresholdInvitation({ ...lapsed, todayET: '2027-02-01' }), null)
  })

  it('marks a covered member whose access ends before the new year as ending', () => {
    assert.equal(thresholdInvitation({ ...base, renewalOffered: true })?.access, 'ending')
  })
})

describe('shouldSendToThreshold', () => {
  it('leaves a pending member on Today in December', () => {
    assert.equal(shouldSendToThreshold(thresholdInvitation(base), '2026-12-15'), false)
  })

  it('sends a pending member to the threshold once the calendar year turns', () => {
    assert.equal(shouldSendToThreshold(thresholdInvitation(base), '2027-01-01'), true)
  })

  it('lets a member who chose Not now into the app', () => {
    assert.equal(shouldSendToThreshold(thresholdInvitation(base), '2027-01-01', true), false)
  })

  it('never sends a lapsed member', () => {
    const invitation = thresholdInvitation({ ...base, hasAccessToCurrentYear: false, lapsed: true, todayET: '2027-01-05' })
    assert.equal(shouldSendToThreshold(invitation, '2027-01-05'), false)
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

describe('remind me later', () => {
  it('stays quiet for seven days, then lets the invitation back', () => {
    const now = Date.UTC(2026, 11, 1)
    const until = quietUntil(now)
    assert.equal(stillQuiet(until, now + 6 * 86_400_000), true)
    assert.equal(stillQuiet(until, now + 7 * 86_400_000), false)
    assert.equal(stillQuiet(null, now), false)
    assert.equal(stillQuiet('1', now), false)
  })

  it('uses new keys from Jan 1, so a December snooze ends with the year', () => {
    const dec = thresholdStorageKeys('p', 2027, 'closing')
    const jan = thresholdStorageKeys('p', 2027, 'open')
    assert.notEqual(dec.pop, jan.pop)
    assert.notEqual(dec.hide, jan.hide)
  })
})
