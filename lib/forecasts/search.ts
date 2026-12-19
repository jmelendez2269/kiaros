import { compareHref, monday, type Window } from './compare'
import { demoChannel, externalSource, parseTime, stamp, watch, type Bookmark } from './model'

type SearchSource = Window &
  Pick<Bookmark, 'channel' | 'seconds' | 'note' | 'source_url' | 'origin'> & { video: string | null }
const stop = new Set(
  'a an about am are did do does for from had has have how i in is it me my of on said say says should talked time to the was were what when where which who will with would you your'.split(
    ' ',
  ),
)
const groups = [
  'creativity creative studio art artist artistic uncommissioned painting writing',
  'protect protecting protected reserve reserving boundaries boundary limits',
  'career employment job jobs work business professional',
  'contract contracts agreement agreements offer offers',
  'rest recovery sleep downtime relaxation',
  'money income salary budget financial finances',
  'relationships relationship partnership partnerships love dating',
  'travel trip trips journey journeys',
  'communication conversation discussions negotiations',
]
const relatedWords = new Map<string, string[]>()
for (const group of groups) {
  const words = group.split(' ')
  for (const word of words) relatedWords.set(word, words)
}
const tokens = (s: string) => s.matchAll(/[\p{L}\p{M}\p{N}]+/gu)
const normalized = (s: string) => s.normalize('NFC').toLowerCase()

export function searchTerms(query: string) {
  const all = [...tokens(query)].map((m) => normalized(m[0]))
  const meaningful = all.filter((w) => !stop.has(w))
  const exact = new Set(meaningful.length ? meaningful : all)
  const similar = new Map<string, string>()
  for (const w of exact) for (const other of relatedWords.get(w) ?? []) similar.set(other, w)
  return { exact, similar }
}

type Match = { offset: number; word: string; score: number; related: boolean }
// Match distinct words within one sentence. A repeated word cannot outweigh
// a passage covering more of the question. Keep offsets in the original text.
export function matchPassage(text: string, query: string | ReturnType<typeof searchTerms>) {
  const { exact, similar } = typeof query === 'string' ? searchTerms(query) : query
  let best: Match | undefined
  for (const sentence of text.matchAll(/[^\r\n.!?。！？]+/gu)) {
    const direct = new Set<string>()
    const near = new Set<string>()
    let anchor: RegExpMatchArray | undefined
    for (const token of tokens(sentence[0])) {
      const word = normalized(token[0])
      if (exact.has(word)) {
        if (!direct.size) anchor = token
        direct.add(word)
        near.delete(word)
      } else {
        const synonym = similar.get(word)
        if (synonym && !direct.has(synonym)) {
          near.add(synonym)
          anchor ??= token
        }
      }
    }
    const score = direct.size * 3 + near.size
    if (anchor && score > (best?.score ?? 0)) {
      best = { offset: sentence.index! + anchor.index!, word: anchor[0], score, related: !direct.size }
      if (direct.size === exact.size) break
    }
  }
  return best
}

function excerpt(text: string, match: Match) {
  const { offset, word } = match
  const start = Math.max(text.lastIndexOf('\n', offset) + 1, offset - 75)
  const newline = text.indexOf('\n', offset)
  const end = Math.min(newline < 0 ? text.length : newline, offset + word.length + 110)
  return {
    before: (start > 0 && text[start - 1] !== '\n' ? '…' : '') + text.slice(start, offset),
    word,
    after: text.slice(offset + word.length, end) + (end < text.length && end !== newline ? '…' : ''),
  }
}

export function searchForecast(s: SearchSource, terms: ReturnType<typeof searchTerms>) {
  const body = matchPassage(s.note, terms)
  const title = matchPassage(s.title, terms)
  const author = matchPassage(s.astrologer, terms)
  if (!body && !title && !author) return
  const score = Math.max(body?.score ?? 0, title?.score ?? 0, author?.score ?? 0)
  const match = body?.score === score ? body : undefined
  const demo = demoChannel(s.channel)
  let seconds = s.seconds
  let timed = false
  if (s.video && s.origin === 'import' && match) {
    const line = s.note.slice(s.note.lastIndexOf('\n', match.offset) + 1, match.offset)
    const timestamp = line.match(/^\s*\[?((?:\d{1,2}:)?\d{1,2}:[0-5]\d)\]?(?:\s|$)/)?.[1]
    if (timestamp && Number.isFinite(parseTime(timestamp))) {
      seconds = parseTime(timestamp)
      timed = true
    }
  }
  const original = demo ? null : s.video ? watch(s.video, seconds) : externalSource(s.source_url)
  const href =
    compareHref(s.starts, s.cadence) +
    (s.cadence === 'Week' && monday(s.starts) !== s.starts ? '&rolling=1' : '') +
    '&open=' +
    s.id +
    '#sources' +
    (match ? '/' + match.offset : '')
  return {
    id: s.id,
    title: s.title,
    astrologer: s.astrologer,
    starts: s.starts,
    ends: s.ends,
    cadence: s.cadence,
    score,
    href,
    original,
    video: !!s.video,
    time: stamp(seconds),
    timed,
    related: (match ?? (title?.score === score ? title : author))!.related,
    label: !match
      ? title?.score === score
        ? 'Title'
        : 'Astrologer'
      : demo
        ? 'Demo'
        : s.origin === 'import'
          ? 'Import'
          : 'Your note',
    snippet: match ? excerpt(s.note, match) : undefined,
  }
}
export type ForecastHit = NonNullable<ReturnType<typeof searchForecast>>
