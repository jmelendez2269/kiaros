import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { isReadingSource, tarotCardSchema, type ReadingSource, type TarotCard } from '@/lib/journal/reading-import'
import { JOURNAL_PHOTO_BUCKET } from '@/lib/journal/reading-photo'
import type { Database } from '@/types/database'

export type ImportedReading = {
  source: ReadingSource
  outsideReading: string | null
  transcript: string | null
  cards: TarotCard[]
  photoUrls: string[]
}

const PHOTO_URL_SECONDS = 60 * 60

/**
 * What came in with a reading: the cards, what the other source said, the
 * conversation and signed links to the photos. Null for an entry the member
 * wrote here. Only call when isReadingImportEnabled() (the columns come from
 * migration 0064).
 */
export async function loadImportedReading(
  supabase: SupabaseClient<Database>,
  entryId: string,
): Promise<ImportedReading | null> {
  const { data: entry, error } = await supabase
    .from('journal_entries')
    .select('id, entry_source, imported_from, imported_reading, imported_transcript, tarot_cards')
    .eq('id', entryId)
    .maybeSingle()

  if (error) {
    console.error('[journal/imported-reading] read failed:', error.message)
    return null
  }
  if (!entry || entry.entry_source !== 'reading_import') return null

  const cardsParse = tarotCardSchema.array().safeParse(entry.tarot_cards ?? [])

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
    source: isReadingSource(entry.imported_from) ? entry.imported_from : 'other',
    outsideReading: entry.imported_reading,
    transcript: entry.imported_transcript,
    cards: cardsParse.success ? cardsParse.data : [],
    photoUrls,
  }
}
