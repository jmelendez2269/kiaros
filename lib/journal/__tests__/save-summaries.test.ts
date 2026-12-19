/**
 * Save confirmations: the sky patterns a journal entry joined, and the topics
 * a saved Stelloquy thread was tagged with.
 * Run: npx tsx --test lib/journal/__tests__/save-summaries.test.ts
 */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeTouchedPatterns, type TouchedPattern } from '../pattern-discoveries'
import { summarizeCaptureTopics } from '../../oracle/capture-topic-summary'

const p = (label: string, sampleSize: number | null): TouchedPattern => ({
  patternType: 'lunar_sign',
  patternKey: label,
  label,
  sampleSize,
})

describe('summarizeTouchedPatterns', () => {
  it('says nothing when the entry joined no patterns', () => {
    assert.equal(summarizeTouchedPatterns([]), null)
  })

  it('names up to three and counts the rest, with how many are established', () => {
    const line = summarizeTouchedPatterns([
      p('Waning Crescent Moon', 5),
      p('Moon in Pisces', 2),
      p('Mercury retrograde', 4),
      p('Saturn square Sun', 1),
      p('Mars trine Venus', null),
    ])
    assert.equal(
      line,
      'This entry joined 5 sky patterns: Waning Crescent Moon, Moon in Pisces, Mercury retrograde and 2 more. 2 of them have enough entries to read.',
    )
  })

  it('handles a single still-forming pattern', () => {
    assert.equal(summarizeTouchedPatterns([p('Moon in Leo', 1)]), 'This entry joined 1 sky pattern: Moon in Leo.')
  })

  it('joins two names with "and"', () => {
    assert.equal(
      summarizeTouchedPatterns([p('Full Moon', 4), p('Moon in Leo', 6)]),
      'This entry joined 2 sky patterns: Full Moon and Moon in Leo. All of them have enough entries to read.',
    )
  })
})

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
