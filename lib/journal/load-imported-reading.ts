import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanConversation } from '@/lib/journal/conversation-cleanup'
import type { JournalConsentState } from '@/lib/journal/consent'
import {
  conversationTurnSchema,
  isReadingSource,
  tarotCardSchema,
  type ConversationTurn,
  type ReadingFollowUp,
  type ReadingSource,
  type TarotCard,
} from '@/lib/journal/reading-import'
import { followUpFromRow } from '@/lib/journal/reading-follow-up'
import { JOURNAL_PHOTO_BUCKET } from '@/lib/journal/reading-photo'
import type { Database } from '@/types/database'

export type ImportedReading = {
  id: string
  title: string | null
  entryDate: string
  source: ReadingSource
  turns: ConversationTurn[]
  cards: TarotCard[]
  kairosRead: string | null
  /** What the member is waiting to hear about, and what came of it. */
  followUp: ReadingFollowUp | null
  photoUrls: string[]
  consent: JournalConsentState
}

const PHOTO_URL_SECONDS = 60 * 60

/**
 * A brought-in reading, ready to show: the conversation's turns, the cards,
 * Kairos's read and signed links to the photos. Null for an entry the member
 * wrote here. Only call when isReadingImportEnabled() (the columns come from
 * migrations 0064 and 0065).
 */
export async function loadImportedReading(
  supabase: SupabaseClient<Database>,
  entryId: string,
): Promise<ImportedReading | null> {
  const { data: entry, error } = await supabase
    .from('journal_entries')
    .select(
      'id, title, entry_date, entry_source, imported_from, imported_conversation, imported_transcript, tarot_cards, kairos_read, follow_up_about, follow_up_on, follow_up_outcome, follow_up_closed_at, include_in_insights, include_in_stelloquy, memory_pinned, memory_importance',
    )
    .eq('id', entryId)
    .maybeSingle()

  if (error) {
    console.error('[journal/imported-reading] read failed:', error.message)
    return null
  }
  if (!entry || entry.entry_source !== 'reading_import') return null

  const storedTurns = conversationTurnSchema.array().safeParse(entry.imported_conversation ?? [])
  const turns =
    storedTurns.success && storedTurns.data.length > 0
      ? storedTurns.data
      : cleanConversation(entry.imported_transcript ?? '').turns
  const cards = tarotCardSchema.array().safeParse(entry.tarot_cards ?? [])

  const { data: attachments } = await supabase
    .from('journal_entry_attachments')
    .select('storage_path')
    .eq('journal_entry_id', entryId)
    .order('created_at', { ascending: true })

  let photoUrls: string[] = []
  const paths = (attachments ?? []).map((row) => row.storage_path)
  if (paths.length > 0) {
    const { data: signed, error: signError } = await supabase.storage
      .from(JOURNAL_PHOTO_BUCKET)
      .createSignedUrls(paths, PHOTO_URL_SECONDS)
    if (signError) console.error('[journal/imported-reading] could not sign photos:', signError.message)
    photoUrls = (signed ?? []).flatMap((item) => (item.signedUrl ? [item.signedUrl] : []))
  }

  return {
    id: entry.id,
    title: entry.title,
    entryDate: entry.entry_date,
    source: isReadingSource(entry.imported_from) ? entry.imported_from : 'other',
    turns,
    cards: cards.success ? cards.data : [],
    kairosRead: entry.kairos_read,
    followUp: followUpFromRow(entry),
    photoUrls,
    consent: {
      include_in_insights: entry.include_in_insights,
      include_in_stelloquy: entry.include_in_stelloquy,
      memory_pinned: entry.memory_pinned,
      memory_importance: entry.memory_importance,
    },
  }
}
