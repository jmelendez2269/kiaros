import assert from 'node:assert/strict'
import test from 'node:test'
import { measure } from './measure'
test('zero minutes is a real answer and invalid measurements never become no', () => {
  assert.equal(measure('minutes', 30, 0), 'no')
  assert.equal(measure('minutes', 30, 30), 'yes')
  assert.equal(measure('minutes', 30, 1441), null)
  assert.equal(measure('energy', 3, 0), null)
  assert.equal(measure('mood', 4, null), null)
  assert.equal(measure('count', 1, 0.5), null)
  assert.equal(measure('rating', 3, 5), 'yes')
})
