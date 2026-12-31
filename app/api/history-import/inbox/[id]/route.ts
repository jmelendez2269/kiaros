import { NextResponse } from 'next/server'
import { z } from 'zod'
import { guardHistoryImport } from '@/lib/history-import/guard'
import { historyImportCopy } from '@/lib/history-import/copy'
import { BODY_MAX, DESTINATIONS, MOMENT_KINDS, TITLE_MAX } from '@/lib/history-import/limits'
import { discardInboxItem, keepInboxItem, updateInboxItem } from '@/lib/history-import/service'

const patchSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  title: z.string().trim().max(TITLE_MAX).optional().nullable(),
  body: z.string().trim().min(1).max(BODY_MAX).optional(),
})

const keepSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().trim().max(TITLE_MAX).optional().nullable(),
  body: z.string().trim().min(1).max(BODY_MAX),
  destination: z.enum(DESTINATIONS),
  momentKind: z.enum(MOMENT_KINDS).optional(),
  includeInInsights: z.boolean().optional(),
  includeInStelloquy: z.boolean().optional(),
})

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await guardHistoryImport({ write: true })
  if (!guard.ok) return guard.response
  const { id } = await context.params
  let payload: z.infer<typeof patchSchema>
  try {
    payload = patchSchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: historyImportCopy.errors.save }, { status: 400 })
  }
  const result = await updateInboxItem(guard.profileId, id, payload)
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ ok: true })
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await guardHistoryImport({ write: true })
  if (!guard.ok) return guard.response
  const { id } = await context.params
  let payload: z.infer<typeof keepSchema>
  try {
    payload = keepSchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: historyImportCopy.errors.save }, { status: 400 })
  }
  const result = await keepInboxItem(guard.profileId, { id, ...payload })
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ id: result.id })
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await guardHistoryImport({ write: true })
  if (!guard.ok) return guard.response
  const { id } = await context.params
  const result = await discardInboxItem(guard.profileId, id)
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ ok: true })
}
