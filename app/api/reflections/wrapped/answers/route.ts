import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

import { getUserProfileId } from '@/lib/ai/usage'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { answersPatchSchema, saveUnwrappedAnswers } from '@/lib/threshold/unwrapped-answers'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }

/** Saves the member's own taps on their Yearly Unwrapped: best and hardest month, three words, a transit that rang true. */
export async function PUT(request: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Please sign in' }, { status: 401, headers })
  const parsed = answersPatchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'That answer did not come through. Please try again.' }, { status: 400, headers })
  // Only a year that is closing or behind: the planner year itself, or earlier.
  if (parsed.data.year > getPlannerYearWithOverride(new Date())) {
    return NextResponse.json({ error: 'That year has not been unwrapped yet.' }, { status: 400, headers })
  }
  const profileId = await getUserProfileId(userId)
  if (!profileId) return NextResponse.json({ error: 'Profile not found' }, { status: 404, headers })
  const result = await saveUnwrappedAnswers(createAdminSupabase(), profileId, parsed.data)
  if (!result.success) return NextResponse.json({ error: result.error }, { status: 503, headers })
  return NextResponse.json(result.data, { headers })
}
