-- ============================================================
-- 0060_curriculum_area_goal.sql
--
-- A course can serve one of the member's area goals. The link is
-- optional and is cleared if the goal is deleted. Writes go through
-- API routes (service role); the existing curriculum_plans RLS
-- already limits reads to the member's own plans.
-- ============================================================

ALTER TABLE public.curriculum_plans
  ADD COLUMN IF NOT EXISTS area_goal_id UUID REFERENCES public.area_goals(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_curriculum_plans_area_goal
  ON public.curriculum_plans (area_goal_id)
  WHERE area_goal_id IS NOT NULL;
