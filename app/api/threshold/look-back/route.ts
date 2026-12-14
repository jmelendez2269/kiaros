import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { hasPlannerAccessToYear, loadThresholdRow } from '@/lib/threshold/load'
import { parseItemAnswer, parseItemKey } from '@/lib/threshold/look-back'
import { priorIntentionsFor, readingForItem, saveIntentionAnswer } from '@/lib/threshold/look-back-load'

// A reading is one model call, well inside this.
export const maxDuration = 90

type Gate =
  | { ok: true; profile: { id: string; natal_chart: unknown; planner_tz: string | null; word_of_year: string | null; year_vision: string | null; what_to_release: string | null }; planYear: number }
  | { ok: false; response: NextResponse }

/** The signed-in member, when their access reaches the year being crossed into. */
async function gate(): Promise<Gate> {
  const { userId } = await auth()
  if (!userId) return { ok: false, response: NextResponse.json({ error: 'Please sign in again.' }, { status: 401 }) }
  const admin = createAdminSupabase()
  const { data: profile, error } = await admin
    .from('user_profiles')
    .select('id, natal_chart, planner_tz, word_of_year, year_vision, what_to_release')
    .eq('clerk_user_id', userId)
    .maybeSingle()
  if (error) return { ok: false, response: NextResponse.json({ error: 'We could not find your profile just now. Please try again.' }, { status: 503 }) }
  if (!profile) return { ok: false, response: NextResponse.json({ error: 'Profile not found' }, { status: 404 }) }
  const now = new Date()
  const planYear = getPlannerYearWithOverride(now)
  const access = await hasPlannerAccessToYear(profile.id, planYear, now)
  if (access === null) return { ok: false, response: NextResponse.json({ error: "We couldn't check your access just now. Please try again in a moment." }, { status: 503 }) }
  if (!access) return { ok: false, response: NextResponse.json({ error: `Your access doesn't include ${planYear} yet.` }, { status: 403 }) }
  return { ok: true, profile, planYear }
}

/** Save the member's answer for one item: last year's word, vision or release, or a goal. */
export async function PUT(req: Request) {
  const g = await gate()
  if (!g.ok) return g.response
  const { profile, planYear } = g

  const parsed = parseItemAnswer(await req.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const admin = createAdminSupabase()
  const value = parsed.value

  if (value.kind === 'goal') {
    const { data: goal, error: goalError } = await admin
      .from('area_goals')
      .select('id')
      .eq('id', value.goalId)
      .eq('user_id', profile.id)
      .maybeSingle()
    if (goalError) return NextResponse.json({ error: 'Could not reach your goals. Please try again.' }, { status: 503 })
    if (!goal) return NextResponse.json({ error: 'That goal was not found.' }, { status: 404 })
    const { error } = await admin
      .from('goal_year_choices')
      .upsert(
        { user_id: profile.id, area_goal_id: value.goalId, plan_year: planYear, choice: value.choice, reshaped_title: value.reshapedTitle },
        { onConflict: 'user_id,area_goal_id,plan_year' },
      )
    if (error) {
      console.error('[threshold/look-back] goal save failed', { code: error.code })
      return NextResponse.json({ error: 'Your answer could not be saved just now. Please try again.' }, { status: 503 })
    }
    return NextResponse.json({ success: true, data: { key: value.key, choice: value.choice, newText: value.reshapedTitle } })
  }

  const threshold = await loadThresholdRow(admin, profile.id, planYear)
  const prior = priorIntentionsFor(threshold.row, profile)
  const saved = await saveIntentionAnswer(admin, profile.id, planYear, value.key, prior[value.key], value.choice, value.newText)
  if (!saved) return NextResponse.json({ error: 'Your answer could not be saved just now. Please try again.' }, { status: 503 })
  return NextResponse.json({ success: true, data: { key: value.key, choice: value.choice, newText: value.newText } })
}

/** The written look back for one item, written once and kept. */
export async function POST(req: Request) {
  const g = await gate()
  if (!g.ok) return g.response
  const body = (await req.json().catch(() => null)) as { key?: unknown } | null
  const item = parseItemKey(body?.key)
  if (!item) return NextResponse.json({ error: 'That item was not found.' }, { status: 400 })
  const result = await readingForItem(g.profile, g.planYear, item.key)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ success: true, data: result.reading })
}
