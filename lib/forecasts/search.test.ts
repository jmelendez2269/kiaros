import test from 'node:test'
import assert from 'node:assert/strict'
import { searchForecast, searchTerms, matchPassage } from './search'

const source = {
  id: 'one',
  title: 'Choices',
  astrologer: 'Mina Lark',
  starts: '2026-12-01',
  ends: '2026-12-07',
  cadence: 'Week' as const,
  channel: null,
  note: '🔮 Intro.\n[1:23] Protect Friday for the studio.',
  video: 'abcdefghijk',
  seconds: 22,
  origin: 'import' as const,
  reflection: 'Private thoughts',
}
test('matches questions to related language and carries only an offset into the URL', () => {
  const hit = searchForecast(source, searchTerms('Who talked about protecting my creative time?'))!
  assert.equal(hit.related, true)
  assert.equal(hit.snippet?.word, 'Protect')
  assert.equal(hit.original, 'https://www.youtube.com/watch?v=abcdefghijk&t=83s')
  assert.equal(
    hit.href,
    '/forecasts/compare?day=2026-12-01&span=Week&rolling=1&open=one#sources/' +
      source.note.indexOf('Protect'),
  )
  assert.equal(searchForecast(source, searchTerms('Private thoughts')), undefined)
  assert.ok(!JSON.stringify(hit).includes('Private thoughts'))
})
test('matches exact terms ahead of synonyms and respects word boundaries', () => {
  assert.equal(matchPassage('Studio time. Creative time.', 'creative time')?.word, 'Creative')
  assert.equal(matchPassage('particular', 'art'), undefined)
  assert.equal(matchPassage('Amélie', 'Amélie')?.offset, 0)
})
test('title and creator results link to saved timestamp, demos never invent links', () => {
  const title = searchForecast(source, searchTerms('choices'))!
  assert.equal(title.label, 'Title')
  assert.equal(title.snippet, undefined)
  assert.ok(title.href.endsWith('#sources'))
  assert.ok(title.original?.endsWith('&t=22s'))
  const author = searchForecast({ ...source, channel: 'demo:mara:one' }, searchTerms('mina'))!
  assert.equal(author.label, 'Astrologer')
  assert.equal(author.original, null)
})
test('clips long uploads to a local snippet and rejects unsafe URLs', () => {
  const hit = searchForecast(
    {
      ...source,
      source_url: 'javascript:alert(1)',
      video: null,
      note: 'test '.repeat(21000) + 'decision' + ' later'.repeat(70),
    },
    searchTerms('decision'),
  )!
  assert.equal(hit.original, null)
  assert.equal(hit.snippet?.word, 'decision')
  assert.ok(hit.snippet!.before.length < 80 && hit.snippet!.after.length < 115)
})
