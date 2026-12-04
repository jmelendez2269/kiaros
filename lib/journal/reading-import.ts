import { z } from 'zod'

/**
 * "Bring in a reading": shared shapes and limits for the browser and the
 * server. No server-only imports here.
 *
 * The conversation is kept as it happened. It is cleaned of the other app's
 * interface text and split into turns, never reworded. Kairos adds its own
 * read alongside, in its own voice.
 */

export const READING_TRANSCRIPT_MAX = 60_000
export const READING_TITLE_MAX = 160
export const READING_BODY_MAX = 12_000
export const KAIROS_READ_MAX = 6_000
export const READING_PHOTO_MAX_BYTES = 4_000_000
export const READING_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const READING_CARDS_MAX = 15
/** Kairos reads a member can ask for each month. Saving is never limited. */
export const KAIROS_READS_PER_MONTH = 60
export const FOLLOW_UP_ABOUT_MAX = 200
export const FOLLOW_UP_OUTCOME_MAX = 4_000
/** The furthest ahead a member can say they expect to hear back. */
export const FOLLOW_UP_MAX_DAYS = 366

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

/** Who the other side of the conversation was, as a speaker name. */
export function otherSpeakerName(source: ReadingSource): string {
  switch (source) {
    case 'chatgpt':
      return 'ChatGPT'
    case 'other_ai':
      return 'The AI'
    case 'reader':
      return 'Your reader'
    default:
      return 'Them'
  }
}

/** For sentences: "from ChatGPT", "with a reader". */
export function sourcePhrase(source: ReadingSource): string {
  return { chatgpt: 'ChatGPT', other_ai: 'another AI', reader: 'a reader', other: 'elsewhere' }[source]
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

export function formatCard(card: TarotCard): string {
  const name = card.reversed ? `${card.name} (reversed)` : card.name
  return card.position ? `${card.position}: ${name}` : name
}

export const conversationTurnSchema = z.object({
  role: z.enum(['member', 'other', 'unknown']),
  text: z.string(),
})

export type ConversationTurn = z.infer<typeof conversationTurnSchema>

/**
 * The entry body: what this was, and the member's own messages from the
 * conversation (words they really wrote). It is what reflections, patterns and
 * Stelloquy's recall read. The other side's words stay in the conversation.
 */
export function composeReadingBody(params: {
  title: string
  source: ReadingSource
  turns: ConversationTurn[]
  cards?: TarotCard[]
  followUp?: ReadingFollowUp | null
}): string {
  const parts: string[] = []
  parts.push(params.title.trim() || (params.source === 'other' ? 'A reading brought in' : `A reading brought in from ${sourcePhrase(params.source)}`))
  if (params.cards && params.cards.length > 0) parts.push(`Cards: ${params.cards.map(formatCard).join(' · ')}`)
  // What happened next comes before the conversation, so a long paste never cuts it off.
  const followUp = describeFollowUp(params.followUp ?? null)
  if (followUp) parts.push(followUp)
  const mine = params.turns.filter((turn) => turn.role === 'member').map((turn) => turn.text.trim()).filter(Boolean)
  if (mine.length > 0) parts.push(mine.join('\n\n'))
  return parts.join('\n\n').slice(0, READING_BODY_MAX)
}

/** What the member is waiting to hear about after a reading, and what came of it. */
export type ReadingFollowUp = {
  /** In the member's words, e.g. "whether I got the job". */
  about: string | null
  /** YYYY-MM-DD: roughly when they expect to hear. */
  on: string | null
  /** In the member's words, once they know. */
  outcome: string | null
  /** Set once the member has answered, or let it go. */
  closedAt: string | null
}

export function followUpDateLabel(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T12:00:00Z`),
  )
}

/** One or two lines for the body and for Stelloquy, or null when there is nothing to say. */
export function describeFollowUp(followUp: ReadingFollowUp | null): string | null {
  if (!followUp) return null
  const lines: string[] = []
  const about = followUp.about?.trim()
  const outcome = followUp.outcome?.trim()
  if (about && !followUp.closedAt && followUp.on) lines.push(`Waiting to hear: ${about}, around ${followUpDateLabel(followUp.on)}.`)
  else if (about) lines.push(`Waiting to hear: ${about}.`)
  if (outcome) lines.push(`What happened: ${outcome}`)
  return lines.length > 0 ? lines.join('\n') : null
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** How much of the conversation goes into the Stelloquy message. Start and end matter most. */
const OPENER_CONVERSATION_BUDGET = 6_000

/**
 * The first message when a member takes a reading to Stelloquy. It carries the
 * cards, Kairos's read and the conversation, so Stelloquy picks up where the
 * other conversation left off. The member sees exactly what is sent.
 */
export function buildStelloquyOpener(params: {
  title: string | null
  dateLabel: string
  source: ReadingSource
  cards: TarotCard[]
  kairosRead: string | null
  turns: ConversationTurn[]
  followUp?: ReadingFollowUp | null
}): string {
  const other = otherSpeakerName(params.source)
  const from = sourcePhrase(params.source)
  const parts: string[] = []
  const what = params.title?.trim() ? `"${params.title.trim()}"` : 'a reading'
  parts.push(
    params.source === 'other'
      ? `I'd like to talk about ${what} from ${params.dateLabel}.`
      : `I'd like to talk about ${what} from ${params.dateLabel}. I had it with ${from}.`,
  )
  if (params.cards.length > 0) parts.push(`The cards: ${params.cards.map(formatCard).join(' · ')}`)
  if (params.kairosRead?.trim()) parts.push(`Your read of it:\n${params.kairosRead.trim()}`)
  const followUp = describeFollowUp(params.followUp ?? null)
  if (followUp) parts.push(followUp)
  if (params.turns.length > 0) {
    const label = (role: ConversationTurn['role']) => (role === 'member' ? 'Me' : role === 'other' ? other : '')
    let text = params.turns
      .map((turn) => (label(turn.role) ? `${label(turn.role)}: ${turn.text.trim()}` : turn.text.trim()))
      .join('\n\n')
    if (text.length > OPENER_CONVERSATION_BUDGET) {
      const half = Math.floor(OPENER_CONVERSATION_BUDGET / 2)
      text = `${text.slice(0, half).trimEnd()}\n\n[…]\n\n${text.slice(-half).trimStart()}`
    }
    parts.push(`The conversation:\n${text}`)
  }
  parts.push('Where would you take this from here?')
  return parts.join('\n\n')
}

/** The first paragraph of the read, trimmed for a tile. */
export function readOpening(read: string | null): string | null {
  const text = read?.trim()
  if (!text) return null
  const firstParagraph = text.split(/\n{2,}/)[0]?.trim() ?? text
  return firstParagraph.length > 280 ? `${firstParagraph.slice(0, 279).trimEnd()}…` : firstParagraph
}
