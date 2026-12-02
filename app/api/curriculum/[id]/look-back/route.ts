import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { generateCourseLookBack } from '@/lib/ai/course-look-back-generator'
import { courseThemes, learningChartText } from '@/lib/curriculum/learner-context'
import type { CurriculumDraft } from '@/types/curriculum'
import type { NatalChart } from '@/types/blueprint'
import type { Json } from '@/types/database'

export const maxDuration = 120

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * Write the look back for a course that has ended: every session done, or
 * its last scheduled day passed. Reads only journal entries written for the
 * course that the member opened to Insights. Stored on the plan, so it is
 * written once; `{ force: true }` writes it again.
 */
export async function POST(req: Request, context: RouteContext) {
  const { id } = await context.params
  let force = false
  try {
    force = Boolean(((await req.json()) as { force?: unknown }).force)
  } catch {
    // No body: write it if there is none yet.
  }

  const supabase = await createServerSupabase()
  const admin = createAdminSupabase()
  const [{ data: profile }, { data: plan, error: planError }] = await Promise.all([
    supabase.from('user_profiles').select('id, natal_chart').maybeSingle(),
    supabase.from('curriculum_plans').select('id, user_id, title, topic, summary, skills, outcomes, status, curriculum').eq('id', id).maybeSingle(),
  ])
  if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  if (planError || !plan || plan.user_id !== profile.id) return NextResponse.json({ error: 'Curriculum not found' }, { status: 404 })
  if (plan.status === 'draft') return NextResponse.json({ error: 'A course gets its look back once it has run.' }, { status: 409 })

  const draft = plan.curriculum as unknown as CurriculumDraft
  if (draft.lookBack && !force) return NextResponse.json({ lookBack: draft.lookBack, cached: true })

  const [{ data: progress }, { data: sessions }, { data: entries }] = await Promise.all([
    admin.from('curriculum_session_progress').select('week_number, session_order, completed_at').eq('curriculum_plan_id', plan.id).not('completed_at', 'is', null),
    admin.from('curriculum_sessions').select('scheduled_for').eq('curriculum_plan_id', plan.id).order('scheduled_for', { ascending: false }).limit(1),
    admin.from('journal_entries').select('entry_date, body').eq('user_id', profile.id).eq('include_in_insights', true).in('transit_context->>theme', courseThemes(plan.title, draft).slice(0, 200)).order('entry_date', { ascending: false }).limit(8),
  ])

  const done = new Set((progress ?? []).map((p) => `${p.week_number}:${p.session_order}`))
  const total = draft.weeks.reduce((n, w) => n + w.sessions.length, 0)
  const today = new Date().toISOString().slice(0, 10)
  const lastDay = sessions?.[0]?.scheduled_for ?? null
  const ended = (total > 0 && done.size >= total) || (lastDay !== null && lastDay < today)
  if (!ended && !force) return NextResponse.json({ error: 'This course is still running. Its look back opens when the last session is done or its last day has passed.' }, { status: 409 })

  let minutesDone = 0
  const weeks = draft.weeks.map((w) => {
    let count = 0
    w.sessions.forEach((s, i) => {
      if (done.has(`${w.weekNumber}:${i + 1}`)) { count += 1; minutesDone += s.minutes }
    })
    return { weekNumber: w.weekNumber, theme: w.theme, done: count, total: w.sessions.length }
  })

  let lookBack
  try {
    lookBack = await generateCourseLookBack(profile.id, {
      title: plan.title,
      topic: plan.topic,
      summary: plan.summary,
      skills: Array.isArray(plan.skills) ? (plan.skills as string[]) : [],
      outcomes: Array.isArray(plan.outcomes) ? (plan.outcomes as string[]) : [],
      weeks,
      sessionsDone: done.size,
      sessionsTotal: total,
      minutesDone,
      entries: (entries ?? []).reverse().map((e) => ({ date: e.entry_date, text: e.body.length > 500 ? `${e.body.slice(0, 499)}…` : e.body })),
      chart: learningChartText((profile.natal_chart as unknown as NatalChart | null) ?? null),
    })
  } catch (error) {
    console.error('[curriculum.look-back] generation failed', error)
    return NextResponse.json({ error: 'The look back could not be written just now. Try again in a moment.' }, { status: 500 })
  }

  const { error: saveError } = await admin
    .from('curriculum_plans')
    .update({ curriculum: { ...draft, lookBack } as unknown as Json })
    .eq('id', plan.id)
  if (saveError) console.error('[curriculum.look-back] save failed', saveError)

  return NextResponse.json({ lookBack, cached: false })
}
