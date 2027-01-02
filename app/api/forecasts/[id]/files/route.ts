import { forecastMember, respond } from '@/lib/forecasts/api'
import { listForecastFiles, saveForecastFile } from '@/lib/forecasts/files'

export const runtime = 'nodejs'

type Params = { params: Promise<{ id: string }> }

/** Files kept with this forecast. */
export async function GET(_req: Request, { params }: Params) {
  const member = await forecastMember({ allowLapsed: true })
  if ('response' in member) return member.response
  const { id } = await params
  return respond(await listForecastFiles(member.profileId, id))
}

/** Keep one uploaded deliverable with this forecast. */
export async function POST(req: Request, { params }: Params) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const { id } = await params
  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) {
    return Response.json({ success: false, error: 'Choose a file to keep with this forecast.' }, { status: 400 })
  }
  return respond(await saveForecastFile(member.profileId, id, file), 201)
}
