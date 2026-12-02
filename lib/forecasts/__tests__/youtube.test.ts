/**
 * Run: npx tsx --test lib/forecasts/__tests__/youtube.test.ts
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  embedUrl,
  formatTimestamp,
  groupTranscript,
  parseTimestamp,
  parseTranscript,
  parseYouTubeVideoId,
  watchUrl,
  yearFromTitle,
} from '../youtube'

const ID = 'dQw4w9WgXcQ'

describe('parseYouTubeVideoId', () => {
  it('reads every common link shape', () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&t=120s&list=PL123`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://music.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}`,
      `https://youtu.be/${ID}?si=abcdef&t=30`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/live/${ID}?feature=share`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
      `youtube.com/watch?v=${ID}`,
      ID,
    ]) {
      assert.equal(parseYouTubeVideoId(link), ID, link)
    }
  })

  it('refuses links that are not a YouTube video', () => {
    for (const link of [
      'https://vimeo.com/123456',
      'https://www.youtube.com/@someastrologer',
      'https://www.youtube.com/watch?v=short',
      'https://evil.example/watch?v=dQw4w9WgXcQ',
      'not a link',
      '',
    ]) {
      assert.equal(parseYouTubeVideoId(link), null, link)
    }
  })
})

describe('timestamps', () => {
  it('formats and parses both ways', () => {
    assert.equal(formatTimestamp(42), '0:42')
    assert.equal(formatTimestamp(872), '14:32')
    assert.equal(formatTimestamp(3723), '1:02:03')
    assert.equal(parseTimestamp('14:32'), 872)
    assert.equal(parseTimestamp('1:02:03'), 3723)
    assert.equal(parseTimestamp('0:61'), null)
    assert.equal(parseTimestamp('soon'), null)
  })

  it('builds watch and embed links that start at a moment', () => {
    assert.equal(watchUrl(ID, 872), `https://www.youtube.com/watch?v=${ID}&t=872s`)
    assert.equal(watchUrl(ID), `https://www.youtube.com/watch?v=${ID}`)
    assert.match(embedUrl(ID, 872, true), /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?.*start=872.*autoplay=1/)
  })
})

describe('yearFromTitle', () => {
  it('finds the one year in a title', () => {
    assert.equal(yearFromTitle('2027 Yearly Forecast for All Signs'), 2027)
    assert.equal(yearFromTitle('Leo Rising: Your Year Ahead (2027)'), 2027)
    assert.equal(yearFromTitle('Weekly horoscope'), null)
    assert.equal(yearFromTitle('From 2026 into 2027'), null)
  })
})

describe('parseTranscript', () => {
  it('reads the panel copy with timestamps on their own lines', () => {
    const text = '0:00\nhey everyone welcome back\n0:04\nto my 2027 forecast\n1:02:03\nlast part'
    assert.deepEqual(parseTranscript(text), [
      { seconds: 0, text: 'hey everyone welcome back' },
      { seconds: 4, text: 'to my 2027 forecast' },
      { seconds: 3723, text: 'last part' },
    ])
  })

  it('reads timestamps on the same line, and chapter lists', () => {
    const text = '00:00 Intro\n02:15 - Jupiter enters Virgo\n[14:32] Eclipse season\nand a wrapped line'
    assert.deepEqual(parseTranscript(text), [
      { seconds: 0, text: 'Intro' },
      { seconds: 135, text: 'Jupiter enters Virgo' },
      { seconds: 872, text: 'Eclipse season and a wrapped line' },
    ])
  })

  it('finds nothing in text without timestamps', () => {
    assert.deepEqual(parseTranscript('just some words\nwith no times'), [])
  })

  it('groups short lines into passages', () => {
    const lines = [0, 5, 12, 31, 40, 70].map((seconds) => ({ seconds, text: `t${seconds}` }))
    assert.deepEqual(groupTranscript(lines, 30), [
      { seconds: 0, text: 't0 t5 t12' },
      { seconds: 31, text: 't31 t40' },
      { seconds: 70, text: 't70' },
    ])
  })
})
