import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { followForecast, listForecasts } from '@/lib/forecasts/service'

/** The member's followed forecasts. */
export async function GET() {
  const member = await forecastMember({ allowLapsed: true })
  if ('response' in member) return member.response
  return respond(await listForecasts(member.profileId))
}

/** Follow a forecast from a YouTube link: { url }. */
export async function POST(req: Request) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body || typeof body.url !== 'string') return badBody()
  const { title, channelName, cadence, day } = body
  return respond(await followForecast(member.profileId, body.url, { title, channelName, cadence, day }), 201)
}
