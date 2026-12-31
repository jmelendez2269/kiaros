import 'server-only'
import type { NatalChart, YearEphemeris } from '@/types/blueprint'
import type { Tables } from '@/types/database'
import { createServerSupabase } from '@/lib/supabase/server'
import { buildOracleSystemPromptSegments } from '@/lib/ai/oracle-system-prompt'
import { loadCurrentBlueprint, toBlueprintPromptRecord } from '@/lib/blueprint/load'
import { houseGridForStelloquy } from '@/lib/blueprint/house-grid-for-stelloquy'
import { loadStelloquyConsent } from './consent'

/** Same chart, Blueprint and sky context the normal Stelloquy chat uses. */
export async function loadTraditionsContext(profileId: string, tradition: string): Promise<string> {
  const supabase = await createServerSupabase()
  const today = new Date().toISOString().slice(0, 10)
  const currentYear = new Date().getFullYear()
  const consent = await loadStelloquyConsent(supabase)

  const [profileRes, ephemerisRes, blueprint, goalsRes] = await Promise.all([
    supabase.from('user_profiles').select('*').maybeSingle(),
    supabase.from('ephemeris_cache').select('data').eq('year', currentYear).maybeSingle(),
    loadCurrentBlueprint(profileId),
    supabase.from('goal_categories').select('name, description, success, sort_order').order('sort_order', { ascending: true }),
  ])

  const planItems = consent.plans
    ? await supabase
        .from('plan_items')
        .select('item_date, title, start_minute, duration_minutes, completed_at, source, area_goals(title)')
        .gte('item_date', today)
        .order('item_date', { ascending: true })
        .limit(20)
    : { data: [] }
  const dailyLogs = consent.checkIns
    ? await supabase.from('daily_logs').select('log_date, energy_level, mood_tag, notes').order('log_date', { ascending: false }).limit(3)
    : { data: [] }

  const houseGrid = houseGridForStelloquy({
    natalChart: profileRes.data?.natal_chart ?? null,
    birthDate: profileRes.data?.birth_date ?? null,
    blueprint,
    goals: [],
  })

  const { cached, dynamic } = buildOracleSystemPromptSegments({
    houseGrid,
    profile: profileRes.data,
    ephemeris: (ephemerisRes.data?.data as unknown as YearEphemeris) ?? null,
    blueprint: toBlueprintPromptRecord(blueprint),
    goalCategories: (goalsRes.data ?? []) as Pick<Tables<'goal_categories'>, 'name' | 'description' | 'success' | 'sort_order'>[],
    areaGoals: [],
    curriculumPlans: [],
    curriculumSessions: [],
    dailyLogs: (dailyLogs.data ?? []) as Pick<Tables<'daily_logs'>, 'log_date' | 'energy_level' | 'mood_tag' | 'notes'>[],
    journalEntries: [],
    oracleCaptures: [],
    patternInsights: [],
    quarterlyReviews: [],
    planItems: ((planItems.data ?? []) as Array<{
      item_date: string
      title: string
      start_minute: number | null
      duration_minutes: number
      completed_at: string | null
      source: string
      area_goals: { title: string } | { title: string }[] | null
    }>).map((item) => {
      const goal = Array.isArray(item.area_goals) ? item.area_goals[0] : item.area_goals
      return {
        item_date: item.item_date,
        title: item.title,
        start_minute: item.start_minute,
        duration_minutes: item.duration_minutes,
        completed_at: item.completed_at,
        source: item.source,
        goal_title: goal?.title ?? null,
      }
    }),
    today,
    tradition,
  })

  const chart = (profileRes.data?.natal_chart ?? null) as NatalChart | null
  const chartNote = chart ? '' : 'Natal chart data is not available.'
  return [cached, dynamic, chartNote].filter(Boolean).join('\n\n')
}
