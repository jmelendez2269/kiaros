import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { segmentUnlabelledConversation, SEGMENTER_MODEL } from '@/lib/ai/conversation-segmenter'
import { getUserProfileId, recordUsage } from '@/lib/ai/usage'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isReadingImportEnabled } from '@/lib/feature-flags'
import { cleanConversation } from '@/lib/journal/conversation-cleanup'
import { journalConsentInputSchema } from '@/lib/journal/consent'
import { createJournalEntry } from '@/lib/journal/entry-service'
import {
  composeReadingBody,
  READING_SOURCES,
  READING_TITLE_MAX,
  READING_TRANSCRIPT_MAX,
} from '@/lib/journal/reading-import'
import { JOURNAL_PHOTO_BUCKET, photoExtension, readPhotoField, type ReadingPhoto } from '@/lib/journal/reading-photo'
import { createServerSupabase } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const maxDuration = 60

/** Pastes this long with no speaker labels are worth asking where the turns are. */
const SEGMENT_MIN_CHARS = 300

const saveReadingSchema = z.object({
  title: z.string().trim().max(READING_TITLE_MAX).optional().nullable(),
  entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose the day it happened.'),
  source: z.enum(READING_SOURCES),
  transcript: z
    .string()
    .max(READING_TRANSCRIPT_MAX, `That conversation is longer than ${READING_TRANSCRIPT_MAX.toLocaleString('en-US')} characters. Please paste the part that matters most.`)
    .optional()
    .nullable(),
  ...journalConsentInputSchema.shape,
})

/**
 * Brings a reading in, in one step. Multipart: `payload` (JSON, the fields
 * above) and an optional `photo`. The conversation is cleaned and split into
 * turns but never reworded. Kairos's read is made afterwards, from the entry
 * page (POST /api/journal/[id]/reading).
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

  const transcript = payload.transcript?.trim() ?? ''
  if (!transcript && !photo.data) {
    return NextResponse.json({ error: 'Paste the conversation, add a photo of the spread, or both.' }, { status: 400 })
  }

  const cleaned = cleanConversation(transcript)
  let turns = cleaned.turns
  if (cleaned.mode === 'none' && transcript.length >= SEGMENT_MIN_CHARS) {
    const segmented = await segmentUnlabelledConversation({ raw: transcript, source: payload.source })
    if (segmented) {
      turns = segmented.turns
      const profileId = await getUserProfileId(userId)
      if (profileId) {
        await recordUsage({
          userId: profileId,
          feature: 'reading_import',
          model: SEGMENTER_MODEL,
          messages: 0,
          inputTokens: segmented.usage.inputTokens,
          outputTokens: segmented.usage.outputTokens,
        })
      }
    }
  }

  const title = payload.title?.trim() || null
  const result = await createJournalEntry({
    title,
    body: composeReadingBody({ title: title ?? '', source: payload.source, turns }),
    entryDate: payload.entry_date,
    consent: {
      include_in_insights: payload.include_in_insights,
      include_in_stelloquy: payload.include_in_stelloquy,
      memory_pinned: payload.memory_pinned,
      memory_importance: payload.memory_importance,
    },
    source: 'reading_import',
    imported: { from: payload.source, transcript: transcript || null, turns },
  })

  if (!result.success) {
    const status = result.code === 'profile_not_found' ? 404 : 500
    return NextResponse.json({ error: result.error }, { status })
  }

  // The entry is saved. A photo that fails to store is reported, not fatal.
  const photoSaved = photo.data
    ? await storeEntryPhoto({ clerkUserId: userId, entryId: result.data.id, photo: photo.data })
    : false

  return NextResponse.json(
    {
      entry: { id: result.data.id },
      photoError: photo.data && !photoSaved ? 'The reading is saved, but the photo could not be stored.' : null,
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
