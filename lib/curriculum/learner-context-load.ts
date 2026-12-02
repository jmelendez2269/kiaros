import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { getDailyLongitudesForDate, getLunarPhaseLabel, lonToSign } from '@/lib/ephemeris/astronomia-adapter'
import type { NatalChart, QuarterBlueprint, WeekBlueprint } from '@/types/blueprint'
import { addDaysISO } from './schedule'
import { loadScheduleSky } from './schedule-sky'
import { courseYearText, learningChartText, sessionDayText } from './learner-context'

export interface CourseGenerationContext {
  chart: string | null
  year: string | null
  otherCourses: string[]
}

/** Quarter number (1–4) of a date. */
const quarterOf = (date: string) => Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1

/**
 * The learner's chart and the year a new course will run through, from the
 * next Monday for `weeks` weeks. Never throws: a missing chart or Blueprint
 * leaves that part out.
 */
export async function loadCourseGenerationContext(userId: string, weeks: number): Promise<CourseGenerationContext> {
  const admin = createAdminSupabase()
  const from = new Date().toISOString().slice(0, 10)
  const to = addDaysISO(from, Math.max(4, weeks) * 7)
  try {
    const years = [...new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))])]
    const [profileRes, blueprintRes, sky, coursesRes] = await Promise.all([
      admin.from('user_profiles').select('natal_chart').eq('id', userId).maybeSingle(),
      admin.from('blueprints').select('plan_year, version, quarters').eq('user_id', userId).in('plan_year', years).eq('status', 'ready').order('version', { ascending: false }),
      loadScheduleSky(userId, from, to),
      admin.from('curriculum_plans').select('title').eq('user_id', userId).eq('status', 'approved').limit(6),
    ])
    const natal = (profileRes.data?.natal_chart as unknown as NatalChart | null) ?? null

    const seen = new Set<number>()
    const quarters: Array<Pick<QuarterBlueprint, 'quarter' | 'theme' | 'intention'>> = []
    const wanted = new Set<string>()
    for (let d = from; d <= to; d = addDaysISO(d, 28)) wanted.add(`${d.slice(0, 4)}:${quarterOf(d)}`)
    wanted.add(`${to.slice(0, 4)}:${quarterOf(to)}`)
    for (const row of blueprintRes.data ?? []) {
      if (seen.has(row.plan_year)) continue
      seen.add(row.plan_year)
      for (const q of (Array.isArray(row.quarters) ? row.quarters : []) as unknown as QuarterBlueprint[]) {
        if (q && wanted.has(`${row.plan_year}:${q.quarter}`)) quarters.push({ quarter: q.quarter, theme: q.theme, intention: q.intention })
      }
    }

    return {
      chart: learningChartText(natal),
      year: courseYearText({ from, to, quarters, energyWeeks: sky.energyWeeks, mercuryRetrograde: sky.mercuryRetrograde }),
      otherCourses: (coursesRes.data ?? []).map((c) => c.title).filter(Boolean),
    }
  } catch (error) {
    console.error('[curriculum] generation context failed', error)
    return { chart: null, year: null, otherCourses: [] }
  }
}

export interface SessionGenerationContext {
  chart: string | null
  day: string | null
  /** The learner's latest entry written for this course, only when they let Insights read it. */
  lastEntry: { date: string; text: string } | null
}

/**
 * The day a lesson is scheduled for, its sky and Blueprint week, and the
 * learner's latest journal entry for the course. Only entries the member has
 * opened to Insights are read, and only that one entry, trimmed.
 */
export async function loadSessionGenerationContext(opts: { userId: string; planId: string; /** The course title and its session titles: entries are saved under either. */ themes: string[]; weekNumber: number; sessionOrder: number }): Promise<SessionGenerationContext> {
  const admin = createAdminSupabase()
  try {
    const [profileRes, sessionRes, entryRes] = await Promise.all([
      admin.from('user_profiles').select('natal_chart').eq('id', opts.userId).maybeSingle(),
      admin.from('curriculum_sessions').select('scheduled_for').eq('curriculum_plan_id', opts.planId).eq('week_number', opts.weekNumber).eq('session_order', opts.sessionOrder).maybeSingle(),
      admin.from('journal_entries').select('entry_date, body').eq('user_id', opts.userId).eq('include_in_insights', true).in('transit_context->>theme', opts.themes.slice(0, 200)).order('entry_date', { ascending: false }).limit(1).maybeSingle(),
    ])
    const natal = (profileRes.data?.natal_chart as unknown as NatalChart | null) ?? null

    let day: string | null = null
    const date = sessionRes.data?.scheduled_for ?? null
    if (date) {
      const lons = getDailyLongitudesForDate(date)
      const before = getDailyLongitudesForDate(addDaysISO(date, -1))
      let diff = lons.mercury - before.mercury
      if (diff > 180) diff -= 360
      if (diff < -180) diff += 360
      const { data: blueprint } = await admin.from('blueprints').select('weeks').eq('user_id', opts.userId).eq('plan_year', Number(date.slice(0, 4))).eq('status', 'ready').order('version', { ascending: false }).limit(1).maybeSingle()
      const week = ((Array.isArray(blueprint?.weeks) ? blueprint.weeks : []) as unknown as WeekBlueprint[]).find((w) => w.startDate <= date && date <= w.endDate)
      day = sessionDayText({
        date,
        moonPhase: getLunarPhaseLabel(lons.sun, lons.moon),
        moonSign: lonToSign(lons.moon),
        mercuryRetrograde: diff < 0,
        week: week ? { theme: week.theme, energyType: week.energyType } : null,
      })
    }

    const body = entryRes.data?.body?.trim()
    return {
      chart: learningChartText(natal),
      day,
      lastEntry: body ? { date: entryRes.data!.entry_date, text: body.length > 700 ? `${body.slice(0, 699)}…` : body } : null,
    }
  } catch (error) {
    console.error('[curriculum] session context failed', error)
    return { chart: null, day: null, lastEntry: null }
  }
}
