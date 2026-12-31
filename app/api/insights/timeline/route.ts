import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { isLifeTimelineEnabled } from '@/lib/life-timeline/flag'
import { loadDetail, loadTimelineProfile, buildOverview } from '@/lib/life-timeline/load'
import { parseTimelineQuery } from '@/lib/life-timeline/query'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { todayISO } from '@/lib/today/get-today-context'

export async function GET(req: Request) {
  if (!isLifeTimelineEnabled()) {
    return NextResponse.json({ success: false, error: 'Not found.' }, { status: 404 })
  }
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ success: false, error: 'Sign in to open the timeline.' }, { status: 401 })

  const url = new URL(req.url)
  const parsed = parseTimelineQuery({
    from: url.searchParams.get('from') ?? undefined,
    to: url.searchParams.get('to') ?? undefined,
    date: url.searchParams.get('date') ?? undefined,
    zoom: url.searchParams.get('zoom') ?? undefined,
  })
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })

  const db = await createServerSupabase()
  const loaded = await loadTimelineProfile(db)
  if (!loaded.ok) return NextResponse.json({ success: false, error: loaded.error }, { status: loaded.status })

  const { data: locationProfile } = await db
    .from('user_profiles')
    .select('birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .maybeSingle()
  const { timeZone } = resolvePlannerLocation(locationProfile)
  const today = todayISO(timeZone)

  try {
    const overview = buildOverview(loaded.profile, loaded.chart, today)
    const detail = await loadDetail({
      db,
      profile: loaded.profile,
      chart: loaded.chart,
      today,
      from: parsed.data.from,
      to: parsed.data.to,
      date: parsed.data.date,
      zoom: parsed.data.zoom,
    })
    return NextResponse.json({ success: true, data: { overview, detail, zoom: parsed.data.zoom ?? 'years' } })
  } catch (err) {
    console.error('[life-timeline] load failed', err instanceof Error ? err.message : '')
    return NextResponse.json(
      { success: false, error: 'The timeline could not be drawn. Refresh the page to try again.' },
      { status: 503 },
    )
  }
}
