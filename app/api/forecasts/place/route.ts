import { badBody, forecastMember, jsonBody, respond } from '@/lib/forecasts/api'
import { placeLibraryImport } from '@/lib/forecasts/service'

export const maxDuration = 180

/** Place an imported library forecast across the year: { libraryId }. */
export async function POST(req: Request) {
  const member = await forecastMember()
  if ('response' in member) return member.response
  const body = await jsonBody(req)
  if (!body || typeof body.libraryId !== 'string') return badBody()
  return respond(await placeLibraryImport(member.profileId, body.libraryId))
}
