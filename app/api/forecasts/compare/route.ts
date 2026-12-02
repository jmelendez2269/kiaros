import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { compareSkyEvent } from '@/lib/forecasts/service'

export const maxDuration = 60

/** Where the astrologers the member follows agree and differ on one sky event: { planYear, cycleId }. */
export async function POST(req: Request) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body) return badBody()
  return respond(await compareSkyEvent(member.profileId, body.planYear, body.cycleId))
}
