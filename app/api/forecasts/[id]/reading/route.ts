import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { readForecastTranscript } from '@/lib/forecasts/service'

// One model call over a long transcript; well under this in practice.
export const maxDuration = 120

/** Read a pasted transcript to find the forecast's moments: { transcript }. The transcript is not stored. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body) return badBody()
  const { id } = await params
  return respond(await readForecastTranscript(member.profileId, id, body.transcript))
}
