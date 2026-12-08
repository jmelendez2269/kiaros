/**
 * The line shown after a Stelloquy thread is saved: the topics it was tagged with.
 * Run: npx tsx --test lib/oracle/__tests__/capture-topic-summary.test.ts
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeCaptureTopics } from '../capture-topic-summary'

describe('summarizeCaptureTopics', () => {
  it('tells the member when topics are still being read', () => {
    assert.match(summarizeCaptureTopics(null), /shortly/)
  })

  it('is honest when nothing stood out', () => {
    assert.equal(summarizeCaptureTopics([]), 'No clear topics stood out in this one.')
  })

  it('turns slugs into words and counts the rest', () => {
    assert.equal(
      summarizeCaptureTopics([
        { kind: 'theme', label: 'career-transition' },
        { kind: 'mood', label: 'tentatively-hopeful' },
        { kind: 'natal_aspect', label: 'Saturn square Uranus' },
        { kind: 'hd_element', label: 'Projector' },
      ]),
      'Picked up 4 topics: career transition, tentatively hopeful, Saturn square Uranus and 1 more.',
    )
  })
})
