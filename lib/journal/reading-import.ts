import { z } from 'zod'

/**
 * "Bring in a reading": shared shapes and limits for the browser and the
 * server. No server-only imports here.
 *
 * Voice rule: the entry body is the member's own words only. What the other
 * source (ChatGPT, another AI, a reader) said is kept in `outsideReading`, and
 * the full conversation in the transcript, so nothing downstream reads another
 * voice as the member's.
 */

export const READING_TRANSCRIPT_MAX = 60_000
export const READING_OUTSIDE_MAX = 4_000
export const READING_BODY_MAX = 12_000
export const READING_PHOTO_MAX_BYTES = 4_000_000
export const READING_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const READING_CARDS_MAX = 15
/** Drafts a member can ask for each month. Saving is never limited. */
export const READING_DRAFTS_PER_MONTH = 60

export type ReadingPhotoType = (typeof READING_PHOTO_TYPES)[number]

export function isReadingPhotoType(value: string): value is ReadingPhotoType {
  return (READING_PHOTO_TYPES as readonly string[]).includes(value)
}

/** Reads the type from the file's own bytes rather than trusting what the browser said. */
export function sniffPhotoType(bytes: Uint8Array): ReadingPhotoType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

export const READING_SOURCES = ['chatgpt', 'other_ai', 'reader', 'other'] as const
export type ReadingSource = (typeof READING_SOURCES)[number]

export const READING_SOURCE_LABEL: Record<ReadingSource, string> = {
  chatgpt: 'ChatGPT',
  other_ai: 'Another AI',
  reader: 'A reader',
  other: 'Somewhere else',
}

/** Heading for what the other source said, e.g. "What ChatGPT said". */
export function outsideReadingHeading(source: ReadingSource | string | null | undefined): string {
  switch (source) {
    case 'chatgpt':
      return 'What ChatGPT said'
    case 'other_ai':
      return 'What the other AI said'
    case 'reader':
      return 'What your reader said'
    default:
      return 'What was said'
  }
}

export function isReadingSource(value: unknown): value is ReadingSource {
  return typeof value === 'string' && (READING_SOURCES as readonly string[]).includes(value)
}

export const tarotCardSchema = z.object({
  name: z.string().trim().min(1).max(80),
  reversed: z.boolean().default(false),
  position: z.string().trim().max(80).nullable().optional(),
})

export type TarotCard = z.infer<typeof tarotCardSchema>

export const readingDraftSchema = z.object({
  title: z.string().trim().max(120),
  question: z.string().trim().max(600),
  cards: z.array(tarotCardSchema).max(READING_CARDS_MAX),
  myWords: z.string().trim().max(4000),
  takeaways: z.string().trim().max(2000),
  outsideReading: z.string().trim().max(READING_OUTSIDE_MAX),
  /** Set when the input wasn't really a reading or the photo couldn't be read. */
  note: z.string().trim().max(400).optional(),
})

export type ReadingDraft = z.infer<typeof readingDraftSchema>

export function formatCard(card: TarotCard): string {
  const name = card.reversed ? `${card.name} (reversed)` : card.name
  return card.position ? `${card.position}: ${name}` : name
}

/** One card per line, "Position: Name (reversed)". The inverse of parseCardLines. */
export function cardsToLines(cards: TarotCard[]): string {
  return cards.map(formatCard).join('\n')
}

/** Reads the editable card list back. "Past: The Tower (reversed)" → position, name, reversed. */
export function parseCardLines(text: string): TarotCard[] {
  return text
    .split('\n')
    .map((line) => line.trim().replace(/^[-*•]\s*/, ''))
    .filter(Boolean)
    .slice(0, READING_CARDS_MAX)
    .map((line) => {
      let rest = line
      let position: string | null = null
      const colon = rest.indexOf(':')
      if (colon > 0 && colon < 40) {
        position = rest.slice(0, colon).trim() || null
        rest = rest.slice(colon + 1).trim()
      }
      const reversedMatch = /\s*\((reversed|rx)\)\s*$/i.exec(rest)
      const reversed = Boolean(reversedMatch)
      if (reversedMatch) rest = rest.slice(0, reversedMatch.index).trim()
      return { name: (rest || line).slice(0, 80), reversed, position: position?.slice(0, 80) ?? null }
    })
}

/**
 * The entry body: the member's question, the cards, their own words and what
 * they're taking from it. Plain text, so it reads well in the journal and the
 * cards are findable by Stelloquy's recall search.
 */
export function composeReadingBody(draft: Pick<ReadingDraft, 'question' | 'cards' | 'myWords' | 'takeaways'>): string {
  const parts: string[] = []
  if (draft.question.trim()) parts.push(`My question: ${draft.question.trim()}`)
  if (draft.cards.length > 0) parts.push(`Cards: ${draft.cards.map(formatCard).join(' · ')}`)
  if (draft.myWords.trim()) parts.push(draft.myWords.trim())
  if (draft.takeaways.trim()) parts.push(`What I'm taking from it: ${draft.takeaways.trim()}`)
  return parts.join('\n\n').slice(0, READING_BODY_MAX)
}
