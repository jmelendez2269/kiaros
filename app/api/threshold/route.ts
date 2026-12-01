import { auth } from '@clerk/nextjs/server'
import { NextResponse, after } from 'next/server'
import { z } from 'zod'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { runBlueprintGeneration } from '@/lib/ai/blueprint-generator'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { hasPlannerAccessToYear, loadThresholdRow } from '@/lib/threshold/load'
import { cleanIntention } from '@/lib/threshold/state'

// Generation runs in after(), same budget as the generate and rollover routes.
export const maxDuration = 300

const intention = z.string().max(2000).optional().nullable()

const bodySchema = z.object({
  /**
   * generate - build the first Blueprint for the new year
   * rebuild  - build a new version of an existing one (once a year)
   * keep     - keep the existing one, only save the intentions
   */
  action: z.enum(['generate', 'rebuild', 'keep']),
  /** Omitted when the member chose "just build it": last year's intentions carry over as they are. */
  intentions: z
    .object({
      word_of_year: intention,
      year_vision: intention,
      what_to_release: intention,
    })
    .optional(),
  carried: z
    .object({ word: z.boolean(), vision: z.boolean(), release: z.boolean() })
    .partial()
    .optional(),
})

export async function POST(req: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Something in that form did not come through. Please try again.' }, { status: 400 })
  const { action, intentions, carried } = parsed.data

  const admin = createAdminSupabase()
  const asOf = new Date()
  const planYear = getPlannerYearWithOverride(asOf)

  const { data: profile, error: profileError } = await admin
    .from('user_profiles')
    .select('id, plan_year, word_of_year, year_vision, what_to_release')
    .eq('clerk_user_id', userId)
    .single()
  if (profileError || !profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })

  const access = await hasPlannerAccessToYear(admin, profile.id, planYear, asOf)
  if (access === null) return NextResponse.json({ error: "We couldn't check your access just now. Please try again in a moment." }, { status: 503 })
  if (!access) return NextResponse.json({ error: `Your access doesn't include ${planYear} yet.` }, { status: 403 })

  const next = intentions
    ? {
        word_of_year: cleanIntention(intentions.word_of_year),
        year_vision: cleanIntention(intentions.year_vision),
        what_to_release: cleanIntention(intentions.what_to_release),
      }
    : {
        word_of_year: profile.word_of_year ?? null,
        year_vision: profile.year_vision ?? null,
        what_to_release: profile.what_to_release ?? null,
      }

  if (action !== 'keep' && !next.year_vision) {
    return NextResponse.json({ error: 'Your Blueprint is shaped around a year vision. Add a line or two before building.' }, { status: 400 })
  }

  const { data: existingRows, error: existingError } = await admin
    .from('blueprints')
    .select('id, status, version')
    .eq('user_id', profile.id)
    .eq('plan_year', planYear)
    .order('version', { ascending: false })
  if (existingError) return NextResponse.json({ error: "We couldn't read your Blueprint just now. Please try again." }, { status: 503 })
  const latest = existingRows?.[0] ?? null

  const threshold = await loadThresholdRow(admin, profile.id, planYear)

  if (action === 'rebuild') {
    if (!latest) return NextResponse.json({ error: `There is no ${planYear} Blueprint to rebuild yet.` }, { status: 409 })
    if (latest.status === 'generating') return NextResponse.json({ error: `Your ${planYear} Blueprint is already being built.` }, { status: 409 })
    // The rebuild is limited to once a year, which needs the threshold record.
    if (!threshold.available) return NextResponse.json({ error: "Rebuilding isn't available just now. Your intentions weren't changed." }, { status: 503 })
    if (threshold.row?.blueprint_action === 'rebuilt') {
      return NextResponse.json({ error: `Your ${planYear} Blueprint has already been rebuilt once this year.` }, { status: 409 })
    }
  }
  if (action === 'keep' && !latest) {
    return NextResponse.json({ error: `There is no ${planYear} Blueprint yet. Build it to finish crossing.` }, { status: 409 })
  }

  // Keep the prior intentions as they were before this crossing, even on a second pass.
  const prior = threshold.row
    ? { prior_word: threshold.row.prior_word, prior_vision: threshold.row.prior_vision, prior_release: threshold.row.prior_release }
    : { prior_word: profile.word_of_year ?? null, prior_vision: profile.year_vision ?? null, prior_release: profile.what_to_release ?? null }

  // A second pass through the threshold never clears an earlier 'rebuilt',
  // which is what holds the rebuild to once a year.
  const blueprintAction =
    action === 'rebuild' ? 'rebuilt' : (threshold.row?.blueprint_action ?? (action === 'keep' ? 'kept' : 'generated'))

  if (threshold.available) {
    const { error: upsertError } = await admin.from('year_thresholds').upsert(
      {
        user_id: profile.id,
        plan_year: planYear,
        ...prior,
        ...next,
        carried: carried ?? (intentions ? {} : { word: true, vision: true, release: true }),
        blueprint_action: blueprintAction,
        completed_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,plan_year' }
    )
    if (upsertError) {
      console.error('[threshold] upsert failed', { profileId: profile.id, code: upsertError.code })
      return NextResponse.json({ error: "We couldn't save your intentions just now. Please try again." }, { status: 500 })
    }
  }

  const { error: profileUpdateError } = await admin
    .from('user_profiles')
    .update({ ...next, plan_year: planYear })
    .eq('id', profile.id)
  if (profileUpdateError) {
    console.error('[threshold] profile update failed', { profileId: profile.id, code: profileUpdateError.code })
    return NextResponse.json({ error: "We couldn't save your intentions just now. Please try again." }, { status: 500 })
  }

  if (action === 'keep') return NextResponse.json({ next: '/today' })

  // generate on a year that already has a Blueprint is a no-op: /renewing picks it up.
  if (action === 'generate' && latest) return NextResponse.json({ next: '/renewing' })

  const version = latest ? latest.version + 1 : 1
  const { data: blueprint, error: insertError } = await admin
    .from('blueprints')
    .insert({ user_id: profile.id, plan_year: planYear, version, status: 'generating' })
    .select('id')
    .single()
  if (insertError || !blueprint) {
    console.error('[threshold] blueprint insert failed', { profileId: profile.id, code: insertError?.code })
    return NextResponse.json({ error: "Your intentions are saved, but the Blueprint couldn't start. Please try again." }, { status: 500 })
  }

  after(() => runBlueprintGeneration({ blueprintId: blueprint.id, userId: profile.id, planYear }))

  return NextResponse.json({ next: '/renewing' })
}
