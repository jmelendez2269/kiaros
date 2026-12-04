import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanConversation } from '@/lib/journal/conversation-cleanup'
import {
  composeReadingBody,
  conversationTurnSchema,
  isReadingSource,
  tarotCardSchema,
  type ConversationTurn,
  type ReadingFollowUp,
  type ReadingSource,
} from '@/lib/journal/reading-import'
import type { Database } from '@/types/database'

/** The columns a reading's body is rebuilt from. */
export const READING_BODY_COLUMNS =
  'id, title, entry_date, entry_source, imported_from, imported_conversation, imported_transcript, tarot_cards, follow_up_about, follow_up_on, follow_up_outcome, follow_up_closed_at'

type FollowUpRow = {
  follow_up_about: string | null
  follow_up_on: string | null
  follow_up_outcome: string | null
  follow_up_closed_at: string | null
}

type ReadingBodyRow = FollowUpRow & {
  title: string | null
  imported_from: string | null
  imported_conversation: unknown
  imported_transcript: string | null
  tarot_cards: unknown
}

export function followUpFromRow(row: FollowUpRow): ReadingFollowUp | null {
  if (!row.follow_up_about && !row.follow_up_on && !row.follow_up_outcome && !row.follow_up_closed_at) return null
  return {
    about: row.follow_up_about,
    on: row.follow_up_on,
    outcome: row.follow_up_outcome,
    closedAt: row.follow_up_closed_at,
  }
}

export function readingSourceOf(row: { imported_from: string | null }): ReadingSource {
  return isReadingSource(row.imported_from) ? row.imported_from : 'other'
}

export function readingTurnsOf(row: { imported_conversation: unknown; imported_transcript: string | null }): ConversationTurn[] {
  const stored = conversationTurnSchema.array().safeParse(row.imported_conversation ?? [])
  return stored.success && stored.data.length > 0 ? stored.data : cleanConversation(row.imported_transcript ?? '').turns
}

/** The entry body for a reading as it stands, with any follow-up in the member's words. */
export function readingBodyFromRow(row: ReadingBodyRow, followUp: ReadingFollowUp | null = followUpFromRow(row)): string {
  const cards = tarotCardSchema.array().safeParse(row.tarot_cards ?? [])
  return composeReadingBody({
    title: row.title ?? '',
    source: readingSourceOf(row),
    turns: readingTurnsOf(row),
    cards: cards.success ? cards.data : [],
    followUp,
  })
}

export type DueFollowUp = {
  id: string
  title: string | null
  entryDate: string
  source: ReadingSource
  about: string | null
  on: string
}

/**
 * Readings whose "when do you expect to hear back?" day has come, oldest
 * first. Read through RLS, so only the member's own. Optional on Today: an
 * error reads as none.
 */
export async function loadDueFollowUps(supabase: SupabaseClient<Database>, todayISO: string): Promise<DueFollowUp[]> {
  const { data, error } = await supabase
    .from('journal_entries')
    .select('id, title, entry_date, imported_from, follow_up_about, follow_up_on')
    .eq('entry_source', 'reading_import')
    .is('follow_up_closed_at', null)
    .not('follow_up_on', 'is', null)
    .lte('follow_up_on', todayISO)
    .order('follow_up_on', { ascending: true })
    .limit(3)
  if (error) {
    console.error('[journal/follow-up] could not load due follow-ups:', error.message)
    return []
  }
  return (data ?? []).flatMap((row) =>
    row.follow_up_on
      ? [
          {
            id: row.id,
            title: row.title,
            entryDate: row.entry_date,
            source: readingSourceOf(row),
            about: row.follow_up_about,
            on: row.follow_up_on,
          },
        ]
      : [],
  )
}
