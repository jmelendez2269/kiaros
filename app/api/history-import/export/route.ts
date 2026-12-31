import { NextResponse } from 'next/server'
import { guardHistoryImport } from '@/lib/history-import/guard'
import { historyImportCopy } from '@/lib/history-import/copy'
import { buildHistoryExport } from '@/lib/history-import/service'

export async function GET(req: Request) {
  const guard = await guardHistoryImport({ write: false })
  if (!guard.ok) return guard.response
  const format = new URL(req.url).searchParams.get('format') === 'md' ? 'md' : 'zip'
  try {
    const file = await buildHistoryExport(guard.profileId, format)
    return new NextResponse(Buffer.from(file.bytes), {
      status: 200,
      headers: {
        'content-type': file.contentType,
        'content-disposition': `attachment; filename="${file.filename}"`,
      },
    })
  } catch (error) {
    console.error('[history-import] export failed:', error)
    return NextResponse.json({ error: historyImportCopy.errors.load }, { status: 500 })
  }
}
