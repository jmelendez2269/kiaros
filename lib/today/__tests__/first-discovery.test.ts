import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextDiscovery } from '../first-discovery'

const blank = { hasEntry: false, included: 0, oracle: false, map: false, following: false }
const rich = { hasEntry: true, included: 3, oracle: true, map: true, following: true }

test('no fabricated milestones for an empty account, including after a week', () => {
  assert.equal(nextDiscovery(blank, 10, false, []), undefined)
})

test('private entries can introduce journal controls without suggesting Insights', () => {
  const privateEntry = { ...blank, hasEntry: true }
  assert.equal(nextDiscovery(privateEntry, 1, false, [])?.id, 'journal')
  assert.equal(nextDiscovery(privateEntry, 1, false, ['journal']), undefined)
})

test('access and real recurring patterns gate advanced suggestions', () => {
  const seen = ['journal', 'insights']
  assert.equal(nextDiscovery({ ...rich, oracle: false }, 2, true, seen), undefined)
  assert.equal(nextDiscovery(rich, 2, true, seen)?.id, 'patterns')
  assert.equal(nextDiscovery(rich, 2, false, seen)?.id, 'map')
  assert.equal(nextDiscovery(rich, 2, true, [...seen, 'patterns', 'map'])?.id, 'research')
  assert.equal(nextDiscovery(rich, 2, false, [...seen, 'map'])?.id, 'forecasts')
})

test('a week of activity surfaces a review once', () => {
  assert.equal(nextDiscovery(rich, 7, true, [])?.id, 'week')
  assert.equal(nextDiscovery(rich, 8, true, ['week'])?.id, 'journal')
})
