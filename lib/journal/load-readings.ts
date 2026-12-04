import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { isReadingSource, readOpening, tarotCardSchema, type ReadingSource, type TarotCard } from '@/lib/journal/reading-import'
import { JOURNAL_PHOTO_BUCKET } from '@/lib/journal/reading-photo'
import type { Database } from '@/types/database'

export type ReadingTile = {
  id: string
  title: string | null
  entryDate: string
  source: ReadingSource
  cards: TarotCard[]
  /** The opening of Kairos's read, or null before it has read it. */
  readOpening: string | null
  photoUrl: string | null
  /** The moon that day, e.g. "Waning Gibbous in Leo". */
  moon: string | null
}

export type LoadReadingsResult = { success: true; data: ReadingTile[] } | { success: false; error: string }

const PHOTO_URL_SECONDS = 60 * 60
const MAX_TILES = 200

/**
 * Every reading the member has brought in, newest first, each with its first
 * photo as a signed link. Only call when isReadingImportEnabled().
 */
export async function loadReadingTiles(supabase: SupabaseClient<Database>): Promise<LoadReadingsResult> {
  const { data: entries, error } = await supabase
    .from('journal_entries')
    .select('id, title, entry_date, imported_from, tarot_cards, kairos_read, lunar_phase, lunar_sign')
    .eq('entry_source', 'reading_import')
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(MAX_TILES)

  if (error) {
    console.error('[journal/readings] read failed:', error.message)
    return { success: false, error: 'Your readings could not be loaded just now. Please try again.' }
  }
  if (!entries || entries.length === 0) return { success: true, data: [] }

  // The first photo of each reading, signed in one call.
  const firstPhoto = new Map<string, string>()
  const { data: attachments } = await supabase
    .from('journal_entry_attachments')
    .select('journal_entry_id, storage_path, created_at')
    .in('journal_entry_id', entries.map((entry) => entry.id))
    .order('created_at', { ascending: true })
  for (const row of attachments ?? []) {
    if (!firstPhoto.has(row.journal_entry_id)) firstPhoto.set(row.journal_entry_id, row.storage_path)
  }

  const urlByPath = new Map<string, string>()
  const paths = [...firstPhoto.values()]
  if (paths.length > 0) {
    const { data: signed, error: signError } = await supabase.storage
      .from(JOURNAL_PHOTO_BUCKET)
      .createSignedUrls(paths, PHOTO_URL_SECONDS)
    if (signError) console.error('[journal/readings] could not sign photos:', signError.message)
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl)
    }
  }

  return {
    success: true,
    data: entries.map((entry) => {
      const cards = tarotCardSchema.array().safeParse(entry.tarot_cards ?? [])
      const path = firstPhoto.get(entry.id)
      return {
        id: entry.id,
        title: entry.title,
        entryDate: entry.entry_date,
        source: isReadingSource(entry.imported_from) ? entry.imported_from : 'other',
        cards: cards.success ? cards.data : [],
        readOpening: readOpening(entry.kairos_read),
        photoUrl: path ? (urlByPath.get(path) ?? null) : null,
        moon: entry.lunar_phase ? `${entry.lunar_phase}${entry.lunar_sign ? ` in ${entry.lunar_sign}` : ''}` : null,
      }
    }),
  }
}
