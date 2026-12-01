import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { saveCourseGoal } from '@/lib/curriculum/course-goal'

const bodySchema = z.object({ goalId: z.string().uuid().nullable() })

interface RouteContext {
  params: Promise<{ id: string }>
}

/** Link a course to one of the member's area goals, or clear the link. */
export async function PATCH(req: Request, context: RouteContext) {
  const { id } = await context.params
  let parsed
  try {
    parsed = bodySchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: 'Body must be { goalId: string | null }' }, { status: 400 })
  }

  const supabase = await createServerSupabase()
  const [{ data: profile }, { data: plan }] = await Promise.all([
    supabase.from('user_profiles').select('id').maybeSingle(),
    supabase.from('curriculum_plans').select('id, user_id').eq('id', id).maybeSingle(),
  ])
  if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  if (!plan || plan.user_id !== profile.id) return NextResponse.json({ error: 'Curriculum not found' }, { status: 404 })

  if (parsed.goalId) {
    const { data: goal } = await createAdminSupabase().from('area_goals').select('id, user_id').eq('id', parsed.goalId).maybeSingle()
    if (!goal || goal.user_id !== profile.id) return NextResponse.json({ error: 'Goal not found' }, { status: 404 })
  }

  const result = await saveCourseGoal(plan.id, parsed.goalId)
  if (!result.ok) {
    return NextResponse.json(
      { error: result.unavailable ? 'Linking a course to a goal is not switched on yet.' : 'Could not save the goal for this course.' },
      { status: result.unavailable ? 503 : 500 }
    )
  }
  return NextResponse.json({ goalId: parsed.goalId })
}
