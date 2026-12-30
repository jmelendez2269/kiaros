import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { getForecast, unfollowForecast, updateForecast } from '@/lib/forecasts/service'

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const member = await forecastMember({ allowLapsed: true })
  if ('response' in member) return member.response
  const { id } = await params
  return respond(await getForecast(member.profileId, id))
}

/** Change the member's notes, the year it is for, or whether it shows on their calendar: { notes?, planYear?, showOnCalendar? }. */
export async function PATCH(req: Request, { params }: Params) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body) return badBody()
  const { id } = await params
  return respond(await updateForecast(member.profileId, id, { notes: body.notes, planYear: body.planYear, showOnCalendar: body.showOnCalendar }))
}

/** Stop following: removes the forecast and its moments. */
export async function DELETE(_req: Request, { params }: Params) {
  const member = await forecastMember({ allowLapsed: true })
  if ('response' in member) return member.response
  const { id } = await params
  return respond(await unfollowForecast(member.profileId, id))
}
