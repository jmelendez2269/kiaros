import { NextResponse } from 'next/server'
import { z } from 'zod'
import { guardHistoryImport } from '@/lib/history-import/guard'
import { historyImportCopy } from '@/lib/history-import/copy'
import {
  AUTHOR_KINDS,
  BODY_MAX,
  HISTORY_SOURCES,
  INBOX_BATCH_MAX,
  TITLE_MAX,
  TRANSCRIPT_MAX,
} from '@/lib/history-import/limits'
import { enqueuePieces, listInbox, loadLifeStory } from '@/lib/history-import/service'

const pieceSchema = z.object({
  title: z.string().trim().max(TITLE_MAX).optional().nullable(),
  body: z.string().trim().min(1).max(BODY_MAX),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  source: z.enum(HISTORY_SOURCES),
  authorKind: z.enum(AUTHOR_KINDS),
  transcript: z.string().max(TRANSCRIPT_MAX).optional().nullable(),
})

const enqueueSchema = z.object({
  pieces: z.array(pieceSchema).min(1).max(INBOX_BATCH_MAX),
})

export async function GET() {
  const guard = await guardHistoryImport({ write: false })
  if (!guard.ok) return guard.response
  try {
    const [inbox, story] = await Promise.all([listInbox(guard.profileId), loadLifeStory(guard.profileId)])
    return NextResponse.json({ inbox, story })
  } catch (error) {
    console.error('[history-import] GET inbox failed:', error)
    return NextResponse.json({ error: historyImportCopy.errors.load }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await guardHistoryImport({ write: true })
  if (!guard.ok) return guard.response
  let payload: z.infer<typeof enqueueSchema>
  try {
    payload = enqueueSchema.parse(await req.json())
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message : null
    return NextResponse.json({ error: message ?? historyImportCopy.errors.save }, { status: 400 })
  }
  const result = await enqueuePieces(
    guard.profileId,
    payload.pieces.map((piece) => ({
      title: piece.title,
      body: piece.body,
      date: piece.date ?? null,
      source: piece.source,
      authorKind: piece.authorKind,
      transcript: piece.transcript,
    })),
  )
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json(result, { status: 201 })
}
