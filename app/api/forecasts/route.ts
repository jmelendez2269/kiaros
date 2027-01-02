import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { followForecast, listForecasts, saveFileForecast } from '@/lib/forecasts/service'

/** The member's followed forecasts. */
export async function GET() {
  const member = await forecastMember({ allowLapsed: true })
  if ('response' in member) return member.response
  return respond(await listForecasts(member.profileId))
}

/** Follow a forecast from a YouTube link, or save one that arrived as a file: { url } or { title, channelName }. */
export async function POST(req: Request) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body) return badBody()
  const { title, channelName, cadence, day } = body
  if (typeof body.url === 'string' && body.url.trim()) {
    return respond(await followForecast(member.profileId, body.url, { title, channelName, cadence, day }), 201)
  }
  return respond(await saveFileForecast(member.profileId, { title, channelName, cadence, day }), 201)
}
