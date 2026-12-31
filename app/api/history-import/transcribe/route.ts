import { NextResponse } from 'next/server'
import { guardHistoryImport } from '@/lib/history-import/guard'
import { historyImportCopy } from '@/lib/history-import/copy'
import { claimPhotoAttempt, enqueuePieces } from '@/lib/history-import/service'
import { readPhotoBytes, transcribeNotebookPhoto } from '@/lib/history-import/transcribe'
import { isIsoDate } from '@/lib/history-import/dates'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: Request) {
  const guard = await guardHistoryImport({ write: true })
  if (!guard.ok) return guard.response
  const form = await req.formData().catch(() => null)
  const file = form?.get('photo')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: historyImportCopy.errors.photo }, { status: 400 })
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const photo = readPhotoBytes(bytes)
  if ('error' in photo) {
    return NextResponse.json({ error: historyImportCopy.errors.photo }, { status: 400 })
  }
  const claimed = await claimPhotoAttempt()
  if (!claimed) {
    return NextResponse.json({ error: historyImportCopy.photoCap }, { status: 429 })
  }
  const read = await transcribeNotebookPhoto(photo)
  if (!read.success) {
    return NextResponse.json({ error: historyImportCopy.errors.transcribe }, { status: 502 })
  }
  const dateField = form?.get('date')
  const chosen = typeof dateField === 'string' && isIsoDate(dateField) ? dateField : null
  const date = read.date && isIsoDate(read.date) ? read.date : chosen
  if (!read.text) {
    return NextResponse.json({ date, text: '', queued: false })
  }
  const queued = await enqueuePieces(guard.profileId, [
    {
      title: 'Notebook page',
      body: read.text,
      date,
      source: 'photo',
      authorKind: 'self',
    },
  ])
  if (queued.error) return NextResponse.json({ error: queued.error }, { status: 400 })
  return NextResponse.json({ date, text: read.text, queued: queued.added > 0 })
}
