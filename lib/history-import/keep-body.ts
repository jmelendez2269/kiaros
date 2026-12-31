import type { ConversationTurn } from '@/lib/journal/reading-import'
import { BODY_MAX } from './limits'

/** Turns were split only when both sides of the conversation are present. */
export function turnsWereSplit(turns: ConversationTurn[]): boolean {
  const member = turns.some((turn) => turn.role === 'member' && turn.text.trim())
  const other = turns.some((turn) => turn.role === 'other' && turn.text.trim())
  return member && other
}

/** Keep the reviewed text, and keep the stored conversation visible in the journal body. */
export function journalBodyForKeep(reviewed: string, transcript: string | null): string {
  const text = reviewed.trim()
  const talk = transcript?.trim() ?? ''
  if (!talk) return text.slice(0, BODY_MAX)
  if (text.includes(talk.slice(0, Math.min(80, talk.length)))) return text.slice(0, BODY_MAX)
  return `${text}\n\n${talk}`.slice(0, BODY_MAX)
}
