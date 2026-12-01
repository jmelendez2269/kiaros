import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { addDaysISO, reflowCourse } from '@/lib/curriculum/schedule'
import { loadScheduleSky } from '@/lib/curriculum/schedule-sky'
import type { CurriculumSessionType } from '@/types/curriculum'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * Re-flow a course that has fallen behind: every unfinished session moves so
 * the next one is on `from` (today, from the member's browser) and the rest
 * keep the course's rhythm and the year's energy. Done and skipped sessions
 * stay where they were. Nothing is marked missed.
 */
export async function POST(req: Request, context: RouteContext) {
  const { id } = await context.params
  let from: string | null = null
  try {
    const body = (await req.json()) as { from?: unknown }
    if (typeof body.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.from)) from = body.from
  } catch {
    // An empty body re-flows from today in UTC.
  }
  const start = from ?? new Date().toISOString().slice(0, 10)

  const supabase = await createServerSupabase()
  const admin = createAdminSupabase()
  const [{ data: profile }, { data: plan, error: planError }] = await Promise.all([
    supabase.from('user_profiles').select('id').maybeSingle(),
    supabase.from('curriculum_plans').select('id, user_id, status, weekly_hours').eq('id', id).maybeSingle(),
  ])
  if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  if (planError || !plan || plan.user_id !== profile.id) return NextResponse.json({ error: 'Curriculum not found' }, { status: 404 })
  if (plan.status !== 'approved') return NextResponse.json({ error: 'Only an active course can be re-flowed.' }, { status: 409 })

  const { data: sessions, error: sessionsError } = await admin
    .from('curriculum_sessions')
    .select('id, week_number, session_order, session_type, estimated_minutes, status')
    .eq('curriculum_plan_id', plan.id)
    .eq('status', 'scheduled')
    .order('week_number', { ascending: true })
    .order('session_order', { ascending: true })
  if (sessionsError) return NextResponse.json({ error: 'Could not load the course’s sessions.' }, { status: 500 })
  if (!sessions?.length) return NextResponse.json({ updated: 0, sessions: [] })

  const weekCount = new Set(sessions.map((s) => s.week_number)).size
  const sky = await loadScheduleSky(profile.id, start, addDaysISO(start, weekCount * 7))
  const slots = reflowCourse({
    remaining: sessions.map((s) => ({ weekNumber: s.week_number, order: s.session_order, type: s.session_type as CurriculumSessionType, minutes: s.estimated_minutes ?? 45 })),
    from: start,
    weeklyHours: Number(plan.weekly_hours) || 3,
    energyWeeks: sky.energyWeeks,
    mercuryRetrograde: sky.mercuryRetrograde,
  })
  const dateFor = new Map(slots.map((slot) => [`${slot.weekNumber}:${slot.order}`, slot.date]))

  const updates = sessions
    .map((s) => ({ id: s.id, weekNumber: s.week_number, order: s.session_order, date: dateFor.get(`${s.week_number}:${s.session_order}`) }))
    .filter((u): u is { id: string; weekNumber: number; order: number; date: string } => Boolean(u.date))
  const results = await Promise.all(updates.map((u) => admin.from('curriculum_sessions').update({ scheduled_for: u.date }).eq('id', u.id)))
  if (results.some((r) => r.error)) return NextResponse.json({ error: 'Some sessions could not be moved. Try again.' }, { status: 500 })

  return NextResponse.json({ updated: updates.length, sessions: updates.map((u) => ({ weekNumber: u.weekNumber, order: u.order, date: u.date })) })
}
