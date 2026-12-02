import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { getForecast, unfollowForecast, updateForecast } from '@/lib/forecasts/service'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const { id } = await params
  return respond(await getForecast(member.profileId, id))
}

/** Change the member's notes or the year the forecast is for: { notes?, planYear? }. */
export async function PATCH(req: Request, { params }: Params) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body) return badBody()
  const { id } = await params
  return respond(await updateForecast(member.profileId, id, { notes: body.notes, planYear: body.planYear }))
}

/** Stop following: removes the forecast and its moments. */
export async function DELETE(_req: Request, { params }: Params) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const { id } = await params
  return respond(await unfollowForecast(member.profileId, id))
}
