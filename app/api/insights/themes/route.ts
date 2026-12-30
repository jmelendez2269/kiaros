import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { requireOracleAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import { readJournalThemes, wordStudies } from '@/lib/ai/journal-theme-extractor'
import { loadStudies } from '@/lib/studies/load-studies'
import { loadChart, loadPastEntries, loadSuggestions } from '@/lib/studies/load-suggestions'
import { isSlow } from '@/lib/studies/insight'
import { todayISO } from '@/lib/today/get-today-context'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'

export const maxDuration = 90

/** Catches up on journal themes and, for Self-discovery, question wording. */
export async function POST(req: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  const denied = await requireOracleAccess(userId)
  if (denied) return denied
  const body = (await req.json().catch(() => ({}))) as { wording?: unknown }
  const db = await createServerSupabase()
  const { data: profile } = await db.from('user_profiles')
    .select('id,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz').eq('clerk_user_id', userId).maybeSingle()
  if (!profile) return NextResponse.json({ success: false, error: 'Profile not found' }, { status: 404 })
  const read = await readJournalThemes(profile.id)
  let worded = 0
  if (body.wording === true) {
    try {
      const today = todayISO(resolvePlannerLocation(profile).timeZone)
      const [chart, entries, { studies }] = await Promise.all([loadChart(userId), loadPastEntries(today), loadStudies(db)])
      const ideas = await loadSuggestions(today, studies, undefined, { entries, chart })
      worded = await wordStudies(profile.id, ideas.filter((i) => !isSlow(i)), entries)
    } catch (err) {
      console.error('[themes] suggestions unavailable', err instanceof Error ? err.message : '')
    }
  }
  return NextResponse.json({ success: true, data: { read, worded } })
}
