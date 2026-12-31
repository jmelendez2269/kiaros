import { NextResponse } from 'next/server'
import { z } from 'zod'
import { guardHistoryImport } from '@/lib/history-import/guard'
import { historyImportCopy } from '@/lib/history-import/copy'
import { BULK_REVIEW_MAX } from '@/lib/history-import/limits'
import { bulkReview } from '@/lib/history-import/service'

const schema = z.object({
  action: z.enum(['keep', 'discard']),
  ids: z.array(z.string().uuid()).min(1).max(BULK_REVIEW_MAX),
})

export async function POST(req: Request) {
  const guard = await guardHistoryImport({ write: true })
  if (!guard.ok) return guard.response
  let payload: z.infer<typeof schema>
  try {
    payload = schema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: historyImportCopy.errors.save }, { status: 400 })
  }
  const result = await bulkReview(guard.profileId, payload.action, payload.ids)
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json(result)
}
