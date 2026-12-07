import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { addMemberMoment } from '@/lib/forecasts/service'

/** Mark a moment by hand: { startSeconds, title, date }. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body) return badBody()
  const { id } = await params
  return respond(
    await addMemberMoment(member.profileId, id, { startSeconds: body.startSeconds, title: body.title, date: body.date }),
    201,
  )
}
