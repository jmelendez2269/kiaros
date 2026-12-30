import 'server-only'
import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isForecastsEnabled } from '@/lib/feature-flags'
import type { ServiceResult } from './service'

/** The signed-in member's profile id, or the response to send instead. */
export async function forecastMember(
  /** Reading and removing what is already saved stays open after a planner lapses. */
  { allowLapsed = false }: { allowLapsed?: boolean } = {},
): Promise<{ profileId: string } | { response: NextResponse }> {
  if (!isForecastsEnabled()) return { response: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  const { userId } = await auth()
  if (!userId) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const profile = await getAppProfile(userId)
  if (profile.status === 'unavailable') {
    return { response: NextResponse.json({ error: 'We could not load your account. Please try again.' }, { status: 503 }) }
  }
  if (profile.status === 'missing') return { response: NextResponse.json({ error: 'Profile not found' }, { status: 404 }) }
  if (!allowLapsed && (await requireActivePlannerAccess(userId)))
    return { response: NextResponse.json({ success: false, error: 'An active planner is required.' }, { status: 403 }) }
  return { profileId: profile.profile.id }
}

export function respond<T>(result: ServiceResult<T>, successStatus = 200): NextResponse {
  return result.success
    ? NextResponse.json({ success: true, data: result.data }, { status: successStatus })
    : NextResponse.json({ success: false, error: result.error }, { status: result.status })
}

/** A JSON body, or null when the request has none or it isn't JSON. */
export async function jsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = (await req.json()) as unknown
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export const badBody = () => NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 })
