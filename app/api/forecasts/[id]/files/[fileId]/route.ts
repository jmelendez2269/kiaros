import { forecastMember, respond } from '@/lib/forecasts/api'
import { deleteForecastFile, readForecastFile } from '@/lib/forecasts/files'

export const runtime = 'nodejs'

type Params = { params: Promise<{ id: string; fileId: string }> }

/** Open a file kept with this forecast. Only the member who saved it can read it. */
export async function GET(_req: Request, { params }: Params) {
  const member = await forecastMember({ allowLapsed: true })
  if ('response' in member) return member.response
  const { id, fileId } = await params
  const found = await readForecastFile(member.profileId, id, fileId)
  if (!found.success) return respond(found)
  const bytes = Buffer.from(await found.data.bytes.arrayBuffer())
  const inline = found.data.file.mime_type.startsWith('image/') || found.data.file.mime_type === 'application/pdf'
  return new Response(bytes, {
    headers: {
      'Content-Type': found.data.file.mime_type,
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'no-store, private',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${found.data.file.file_name.replace(/["\\\r\n]/g, '')}"`,
    },
  })
}

/** Remove one kept file. */
export async function DELETE(_req: Request, { params }: Params) {
  const member = await forecastMember({ allowLapsed: true })
  if ('response' in member) return member.response
  const { id, fileId } = await params
  return respond(await deleteForecastFile(member.profileId, id, fileId))
}
