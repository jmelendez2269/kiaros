import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isReadingImportEnabled } from '@/lib/feature-flags'
import { journalConsentInputSchema } from '@/lib/journal/consent'
import { createJournalEntry } from '@/lib/journal/entry-service'
import {
  READING_BODY_MAX,
  READING_CARDS_MAX,
  READING_OUTSIDE_MAX,
  READING_SOURCES,
  READING_TRANSCRIPT_MAX,
  tarotCardSchema,
} from '@/lib/journal/reading-import'
import { JOURNAL_PHOTO_BUCKET, photoExtension, readPhotoField, type ReadingPhoto } from '@/lib/journal/reading-photo'
import { createServerSupabase } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const maxDuration = 60

const saveReadingSchema = z.object({
  title: z.string().trim().max(160).optional().nullable(),
  body: z.string().trim().min(1, 'The entry needs a few words of your own before it can be saved.').max(READING_BODY_MAX),
  entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the day the reading happened.'),
  source: z.enum(READING_SOURCES),
  outside_reading: z.string().trim().max(READING_OUTSIDE_MAX).optional().nullable(),
  transcript: z.string().trim().max(READING_TRANSCRIPT_MAX).optional().nullable(),
  cards: z.array(tarotCardSchema).max(READING_CARDS_MAX).default([]),
  ...journalConsentInputSchema.shape,
})

/**
 * Saves a reading the member has reviewed. Multipart: `payload` (JSON, the
 * fields above) and an optional `photo`. The entry is stamped with the sky of
 * the day the reading happened, like any journal entry.
 */
export async function POST(req: Request) {
  if (!isReadingImportEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const accessError = await requireActivePlannerAccess(userId)
  if (accessError) return accessError

  const form = await req.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: 'Expected a form upload.' }, { status: 400 })

  const payloadRaw = form.get('payload')
  let payload: z.infer<typeof saveReadingSchema>
  try {
    payload = saveReadingSchema.parse(JSON.parse(typeof payloadRaw === 'string' ? payloadRaw : ''))
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message : null
    return NextResponse.json({ error: message ?? 'The reading could not be read. Please try again.' }, { status: 400 })
  }

  const photo = await readPhotoField(form.get('photo'))
  if (!photo.success) return NextResponse.json({ error: photo.error }, { status: 400 })

  const result = await createJournalEntry({
    title: payload.title,
    body: payload.body,
    entryDate: payload.entry_date,
    consent: {
      include_in_insights: payload.include_in_insights,
      include_in_stelloquy: payload.include_in_stelloquy,
      memory_pinned: payload.memory_pinned,
      memory_importance: payload.memory_importance,
    },
    source: 'reading_import',
    imported: {
      from: payload.source,
      outsideReading: payload.outside_reading ?? null,
      transcript: payload.transcript ?? null,
      cards: payload.cards,
    },
  })

  if (!result.success) {
    const status = result.code === 'profile_not_found' ? 404 : 500
    return NextResponse.json({ error: result.error }, { status })
  }

  // The entry is saved. A photo that fails to store is reported, not fatal.
  let photoSaved = false
  if (photo.data) {
    photoSaved = await storeEntryPhoto({
      clerkUserId: userId,
      entryId: result.data.id,
      photo: photo.data,
    })
  }

  return NextResponse.json(
    {
      entry: result.data,
      photoSaved,
      photoError: photo.data && !photoSaved ? 'The entry is saved, but the photo could not be stored. You can try bringing it in again later.' : null,
    },
    { status: 201 },
  )
}

async function storeEntryPhoto(params: {
  clerkUserId: string
  entryId: string
  photo: ReadingPhoto
}): Promise<boolean> {
  const supabase = await createServerSupabase()
  const { data: profile } = await supabase.from('user_profiles').select('id').maybeSingle()
  if (!profile) return false

  const path = `${params.clerkUserId}/${params.entryId}/${crypto.randomUUID()}.${photoExtension(params.photo.mediaType)}`
  const { error: uploadError } = await supabase.storage
    .from(JOURNAL_PHOTO_BUCKET)
    .upload(path, params.photo.data, { contentType: params.photo.mediaType, upsert: false })
  if (uploadError) {
    console.error('[journal/import] photo upload failed:', uploadError.message)
    return false
  }

  const { error: rowError } = await supabase.from('journal_entry_attachments').insert({
    user_id: profile.id,
    journal_entry_id: params.entryId,
    storage_path: path,
    mime_type: params.photo.mediaType,
    byte_size: params.photo.size,
  })
  if (rowError) {
    console.error('[journal/import] attachment row failed:', rowError.message)
    await supabase.storage.from(JOURNAL_PHOTO_BUCKET).remove([path])
    return false
  }
  return true
}
