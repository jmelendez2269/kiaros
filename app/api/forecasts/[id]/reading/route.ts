import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { readForecastTranscript } from '@/lib/forecasts/service'

// Long transcripts are read in parallel sections.
export const maxDuration = 180

/** Read a pasted transcript to find the forecast's moments: { transcript }. The text is kept with the forecast. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body) return badBody()
  const { id } = await params
  return respond(await readForecastTranscript(member.profileId, id, body.transcript))
}
