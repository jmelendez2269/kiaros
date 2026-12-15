import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import {
  SKY_HEMISPHERE_COOKIE,
  hemisphereForLatitude,
  parseSkyHemisphereChoice,
  type SkyHemisphereChoice,
} from '@/components/today/sky-moods'

/**
 * The account's choice of seasons for the Today sky banner.
 * GET: { choice, fromLocation } — fromLocation is what "match where I plan from" gives.
 * PUT { choice: 'north' | 'south' | null }: saves it.
 */
export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const admin = createAdminSupabase()
  const { data: location, error: locationError } = await admin
    .from('user_profiles')
    .select('birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .eq('clerk_user_id', userId)
    .maybeSingle()
  if (locationError) return NextResponse.json({ error: 'Could not load your location.' }, { status: 500 })

  const { data: sky, error: skyError } = await admin
    .from('user_profiles')
    .select('sky_hemisphere')
    .eq('clerk_user_id', userId)
    .maybeSingle()
  if (skyError) return NextResponse.json({ error: 'Could not load this setting.' }, { status: 500 })

  return NextResponse.json({
    choice: parseSkyHemisphereChoice(sky?.sky_hemisphere),
    fromLocation: hemisphereForLatitude(resolvePlannerLocation(location).lat),
  })
}

export async function PUT(req: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = (await req.json().catch(() => null)) as { choice?: unknown } | null
  const raw = body?.choice
  if (raw !== null && raw !== 'north' && raw !== 'south') {
    return NextResponse.json({ error: 'choice must be "north", "south" or null.' }, { status: 400 })
  }
  const choice = raw as SkyHemisphereChoice

  const admin = createAdminSupabase()
  const { data, error } = await admin
    .from('user_profiles')
    .update({ sky_hemisphere: choice })
    .eq('clerk_user_id', userId)
    .select('id')
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not save this setting.' }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'No profile to save to yet.' }, { status: 404 })

  // The account is the source now: drop the old device-only choice so it
  // can't outlive "match where I plan from".
  const response = NextResponse.json({ choice })
  response.cookies.delete(SKY_HEMISPHERE_COOKIE)
  return response
}
