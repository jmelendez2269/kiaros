import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { lookupVideo } from '@/lib/forecasts/service'

/** Public title and channel for a YouTube link: { url }. Saves nothing. */
export async function POST(req: Request) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body || typeof body.url !== 'string') return badBody()
  return respond(await lookupVideo(body.url))
}
