import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminSupabase } from '@/lib/supabase/admin'

/**
 * The link from a course to the area goal it serves
 * (curriculum_plans.area_goal_id, migration 0060). Read and written apart
 * from every other curriculum query, and every reader tolerates the column
 * being absent: until the migration runs, courses simply have no goal.
 */

/** The admin client without the generated types, which predate the column. */
function untyped(): SupabaseClient {
  return createAdminSupabase() as unknown as SupabaseClient
}

export interface CourseGoalLink {
  /** False until migration 0060 has run. */
  available: boolean
  goalId: string | null
}

export async function loadCourseGoal(planId: string): Promise<CourseGoalLink> {
  const { data, error } = await untyped().from('curriculum_plans').select('area_goal_id').eq('id', planId).maybeSingle()
  if (error) return { available: false, goalId: null }
  const goalId = (data as { area_goal_id?: unknown } | null)?.area_goal_id
  return { available: true, goalId: typeof goalId === 'string' ? goalId : null }
}

export async function saveCourseGoal(planId: string, goalId: string | null): Promise<{ ok: true } | { ok: false; unavailable: boolean }> {
  const { error } = await untyped().from('curriculum_plans').update({ area_goal_id: goalId }).eq('id', planId)
  if (!error) return { ok: true }
  const unavailable = /area_goal_id/.test(error.message ?? '') || error.code === '42703' || error.code === 'PGRST204'
  return { ok: false, unavailable }
}

export interface GoalCourse {
  id: string
  title: string
  status: string
  goalId: string
}

/** A member's courses that serve a goal, by goal. Empty when the column is absent. */
export async function loadCoursesByGoal(userId: string, goalIds?: string[]): Promise<Map<string, GoalCourse[]>> {
  const byGoal = new Map<string, GoalCourse[]>()
  let query = untyped().from('curriculum_plans').select('id, title, status, area_goal_id').eq('user_id', userId).not('area_goal_id', 'is', null).neq('status', 'archived')
  if (goalIds?.length) query = query.in('area_goal_id', goalIds)
  const { data, error } = await query
  if (error || !Array.isArray(data)) return byGoal
  for (const row of data as Array<{ id: string; title: string; status: string; area_goal_id: string | null }>) {
    if (!row.area_goal_id) continue
    const course = { id: row.id, title: row.title, status: row.status, goalId: row.area_goal_id }
    byGoal.set(row.area_goal_id, [...(byGoal.get(row.area_goal_id) ?? []), course])
  }
  return byGoal
}
