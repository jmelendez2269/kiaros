/**
 * The text a prepared reflection leads with, from a raw report row: its
 * opening when it was written from the member's records, else its sky
 * reading. null when it is prepared but has neither; undefined when the
 * report is not something to read yet (being prepared, failed, or out of date).
 */
/**
 * Sentences that talk about the records rather than the period ("Only two
 * days carry your words this week, so this reflection stays close to what
 * you wrote"). They belong in the full reflection, never as a preview.
 */
const ABOUT_THE_RECORDS = [
  /\bthis (reflection|look back|reading)\b/i,
  /\bfull picture\b/i,
  /\b(carry|carries|hold|holds) your words\b/i,
  /\bdrawn from what you\b/i,
  /\bwhat you (actually )?(wrote|recorded|shared|logged)\b/i,
  /\bonly (one|two|three|four|five|six|a few|\d+) (days?|entries|check-ins|records)\b/i,
  /\b(nothing|little) (was )?(written|recorded)\b/i,
]

function splitSentences(text: string): string[] {
  return text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g)?.map(s => s.trim()).filter(Boolean) ?? []
}

/** The text with any leading sentences about the records removed; null when nothing else is left. */
export function withoutRecordsPreamble(text: string): string | null {
  const sentences = splitSentences(text)
  const first = sentences.findIndex(s => !ABOUT_THE_RECORDS.some(re => re.test(s)))
  return first === -1 ? null : sentences.slice(first).join(' ')
}

export function reflectionLine(row: { status?: unknown; content?: unknown; analysis?: unknown }): string | null | undefined {
  if (row.status !== 'ready' && row.status !== 'empty') return undefined
  const text = (value: unknown, ...path: string[]): string | null => {
    let node = value
    for (const key of path) {
      if (!node || typeof node !== 'object') return null
      node = (node as Record<string, unknown>)[key]
    }
    return typeof node === 'string' && node.trim() ? node.trim() : null
  }
  const rawOpening = text(row.content, 'opening', 'text')
  const opening = rawOpening ? withoutRecordsPreamble(rawOpening) : null
  const sky = text(row.analysis, 'sky', 'sections', 'sky') ?? text(row.analysis, 'sky', 'sections', 'thread')
  if (row.status === 'ready') return opening ?? sky
  // "empty" with no sky reading is the old blank state: nothing to read.
  return sky ?? undefined
}
