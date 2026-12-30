/** Preparing any pasted forecast text for reading. Pure. */
import { groupTranscript, parseTimestamp, parseTranscript, type TranscriptLine } from './youtube'

export const MIN_TEXT_CHARS = 200
const PASSAGE_CHARS = 700
/** One model call reads about this much; longer text is split into sections. */
export const SECTION_CHARS = 30_000
export const MAX_SECTIONS = 5

/** SRT and WebVTT cues become "0:04 words" lines. Other text passes through. */
export function normalizeCaptions(input: string): string {
  const cue = /^((?:\d{1,2}:)?\d{1,2}:\d{2})[.,]\d{1,3}\s+-->/
  if (!input.split(/\r?\n/).some((l) => cue.test(l.trim()))) return input
  const out: string[] = []
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim()
    const match = line.match(cue)
    if (match) {
      const seconds = parseTimestamp(match[1])
      if (seconds !== null) out.push(`${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`)
    } else if (out.length && line && !/^\d+$/.test(line)) out.push(line.replace(/<[^>]+>/g, ''))
  }
  return out.join('\n')
}

/** YouTube's panel sometimes copies a spoken duration ("4 seconds") after each time. */
function dropSpokenDurations(input: string) {
  return input.replace(/^((?:\d{1,2}:)?\d{1,2}:\d{2})\r?\n(?:\d+ (?:hours?|minutes?|seconds?)[, ]*)+\r?$/gm, '$1')
}

function chunk(text: string): string[] {
  const pieces = text.replace(/\r/g, '').split(/\n\s*\n|(?<=[.!?])\s+|\n/).flatMap((p) => {
    const clean = p.replace(/\s+/g, ' ').trim()
    if (clean.length <= PASSAGE_CHARS) return clean ? [clean] : []
    const parts: string[] = []
    let rest = clean
    while (rest.length > PASSAGE_CHARS) {
      const cut = rest.lastIndexOf(' ', PASSAGE_CHARS)
      const at = cut > 200 ? cut : PASSAGE_CHARS
      parts.push(rest.slice(0, at))
      rest = rest.slice(at).trim()
    }
    return rest ? [...parts, rest] : parts
  })
  const chunks: string[] = []
  for (const piece of pieces) {
    const last = chunks[chunks.length - 1]
    if (last !== undefined && last.length + piece.length < PASSAGE_CHARS) chunks[chunks.length - 1] = last + ' ' + piece
    else chunks.push(piece)
  }
  return chunks
}

export type PreparedTranscript = { timed: boolean; lines: TranscriptLine[]; passages: TranscriptLine[] }

/**
 * Timestamped text keeps its times. Plain text is cut into numbered passages;
 * the number travels in `seconds` and is never shown as a time.
 */
export function prepareTranscript(input: string): PreparedTranscript | null {
  const text = dropSpokenDurations(normalizeCaptions(input))
  const lines = parseTranscript(text)
  const timedChars = lines.reduce((n, l) => n + l.text.length, 0)
  if (lines.length >= 3 && timedChars > text.replace(/\s+/g, ' ').length * 0.5)
    return { timed: true, lines, passages: groupTranscript(lines) }
  if (text.trim().length < MIN_TEXT_CHARS) return null
  const plain = chunk(text).map((t, i) => ({ seconds: i, text: t }))
  return { timed: false, lines: plain, passages: plain }
}

export function splitSections(passages: TranscriptLine[], size = SECTION_CHARS, max = MAX_SECTIONS) {
  const sections: TranscriptLine[][] = []
  let used = 0
  let unreadTail = false
  for (const p of passages) {
    const cost = p.text.length + 10
    if (!sections.length || used + cost > size) {
      if (sections.length === max) {
        unreadTail = true
        break
      }
      sections.push([])
      used = 0
    }
    sections[sections.length - 1].push(p)
    used += cost
  }
  return { sections, unreadTail }
}
