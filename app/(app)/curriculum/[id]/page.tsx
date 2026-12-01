import { notFound } from 'next/navigation'
import { createServerSupabase } from '@/lib/supabase/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { CurriculumDetail } from '@/components/curriculum/CurriculumDetail'
import { loadCourseGoal } from '@/lib/curriculum/course-goal'
import type {
  CurriculumPlanRow,
  CurriculumSessionProgressRow,
} from '@/types/curriculum'

export default async function CurriculumDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createServerSupabase()
  const admin = createAdminSupabase()

  const { data, error } = await supabase
    .from('curriculum_plans')
    .select(
      'id, topic, title, status, intensity, duration_weeks, weekly_hours, objectives, outcomes, skills, curriculum, summary, constraints, start_date, approved_at, created_at'
    )
    .eq('id', id)
    .maybeSingle()

  if (error || !data) {
    notFound()
  }

  const plan = data as unknown as CurriculumPlanRow

  const [{ data: progressRows }, { data: scheduleRows }, goalLink, { data: goalRows }] = await Promise.all([
    admin
      .from('curriculum_session_progress')
      .select('id, curriculum_plan_id, week_number, session_order, completed_at, updated_at')
      .eq('curriculum_plan_id', plan.id),
    admin
      .from('curriculum_sessions')
      .select('week_number, session_order, scheduled_for, status')
      .eq('curriculum_plan_id', plan.id),
    loadCourseGoal(plan.id),
    supabase
      .from('area_goals')
      .select('id, title, status, goal_categories(name)')
      .neq('status', 'archived')
      .order('sort_order', { ascending: true }),
  ])

  const progress = (progressRows ?? []) as CurriculumSessionProgressRow[]

  const schedule = (scheduleRows ?? []).map((row) => ({
    weekNumber: row.week_number,
    order: row.session_order,
    date: row.scheduled_for,
    status: row.status as 'scheduled' | 'done' | 'skipped',
  }))

  const goals = (goalRows ?? []).map((row) => {
    const category = row.goal_categories as unknown as { name: string } | { name: string }[] | null
    const area = Array.isArray(category) ? category[0]?.name : category?.name
    return { id: row.id, title: row.title, area: area ?? null }
  })

  return (
    <CurriculumDetail
      initialPlan={plan}
      initialProgress={progress}
      initialSchedule={schedule}
      goalLink={{ available: goalLink.available, goalId: goalLink.goalId, goals }}
    />
  )
}
