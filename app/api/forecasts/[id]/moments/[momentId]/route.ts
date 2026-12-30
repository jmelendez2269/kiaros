import { forecastMember, respond } from '@/lib/forecasts/api'
import { deleteMoment } from '@/lib/forecasts/service'

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; momentId: string }> }) {
  const member = await forecastMember({ allowLapsed: true })
  if ('response' in member) return member.response
  const { id, momentId } = await params
  return respond(await deleteMoment(member.profileId, id, momentId))
}
