import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { draftReadingEntry, READING_IMPORT_MODEL } from '@/lib/ai/reading-import-generator'
import { getMonthlyUsage, getUserProfileId, recordUsage } from '@/lib/ai/usage'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isReadingImportEnabled } from '@/lib/feature-flags'
import {
  isReadingSource,
  READING_DRAFTS_PER_MONTH,
  READING_TRANSCRIPT_MAX,
} from '@/lib/journal/reading-import'
import { readPhotoField } from '@/lib/journal/reading-photo'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * Drafts a journal entry from a pasted conversation and an optional photo of
 * the spread. Saves nothing: the member edits the draft, then saves it through
 * POST /api/journal/import.
 */
export async function POST(req: Request) {
  if (!isReadingImportEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const accessError = await requireActivePlannerAccess(userId)
  if (accessError) return accessError

  const form = await req.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: 'Expected a form upload.' }, { status: 400 })

  const source = form.get('source')
  if (!isReadingSource(source)) return NextResponse.json({ error: 'Choose where the reading came from.' }, { status: 400 })

  const transcriptRaw = form.get('transcript')
  const transcript = typeof transcriptRaw === 'string' ? transcriptRaw.trim() : ''
  if (transcript.length > READING_TRANSCRIPT_MAX) {
    return NextResponse.json(
      { error: `That conversation is longer than ${READING_TRANSCRIPT_MAX.toLocaleString('en-US')} characters. Please paste the part that matters most.` },
      { status: 400 },
    )
  }
  const contextRaw = form.get('context')
  const context = typeof contextRaw === 'string' ? contextRaw.trim().slice(0, 1000) : ''

  const photo = await readPhotoField(form.get('photo'))
  if (!photo.success) return NextResponse.json({ error: photo.error }, { status: 400 })

  if (!transcript && !photo.data) {
    return NextResponse.json({ error: 'Paste the conversation, add a photo of the spread, or both.' }, { status: 400 })
  }

  const profileId = await getUserProfileId(userId)
  if (!profileId) return NextResponse.json({ error: 'User profile not found' }, { status: 404 })

  const used = await getMonthlyUsage(profileId, 'reading_import')
  if (used.messageCount >= READING_DRAFTS_PER_MONTH) {
    return NextResponse.json(
      { error: 'You have brought in a lot of readings this month. You can still write this one in by hand, and drafting opens again next month.' },
      { status: 429 },
    )
  }

  const result = await draftReadingEntry({
    source,
    transcript,
    context,
    photo: photo.data ? { data: photo.data.data, mediaType: photo.data.mediaType } : null,
  })
  if (!result.success) return NextResponse.json({ error: result.error }, { status: 502 })

  await recordUsage({
    userId: profileId,
    feature: 'reading_import',
    model: READING_IMPORT_MODEL,
    messages: 1,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
  })

  return NextResponse.json({ draft: result.data })
}
