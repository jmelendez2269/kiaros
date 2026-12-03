import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getUserProfileId } from '@/lib/ai/usage'
import { loadYearWrapped } from '@/lib/threshold/load-wrapped'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }
const querySchema = z.object({ year: z.coerce.number().int().min(2000).max(2100) })

/** What the interactive Yearly Unwrapped shows for one year. Dates, counts, the sky and the year report's own lines. */
export async function GET(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Please sign in' }, { status: 401, headers })
  const parsed = querySchema.safeParse({ year: new URL(request.url).searchParams.get('year') })
  if (!parsed.success) return NextResponse.json({ error: 'Invalid year' }, { status: 400, headers })
  try {
    const profileId = await getUserProfileId(userId)
    if (!profileId) return NextResponse.json({ error: 'Profile not found' }, { status: 404, headers })
    const wrapped = await loadYearWrapped(profileId, parsed.data.year)
    if (!wrapped) return NextResponse.json({ error: 'Your Unwrapped is unavailable right now.' }, { status: 503, headers })
    return NextResponse.json(wrapped, { headers })
  } catch (error) {
    console.error('[reflections/wrapped] unavailable', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Your Unwrapped is unavailable right now.' }, { status: 503, headers })
  }
}
