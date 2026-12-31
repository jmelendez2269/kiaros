import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import {
  computeHumanDesign,
  isHumanDesignStale,
  parseStoredHumanDesign,
  type HumanDesignBirthInput,
  type HumanDesignChart,
} from '@/lib/human-design'
import { calculateHumanDesignTransitWeather } from '@/lib/human-design-transits'
import type { HumanDesignTransitWeather } from '@/lib/human-design-transit-model'
import { todayISO } from '@/lib/today/get-today-context'

function resolveChart(profile: HumanDesignBirthInput & { human_design: unknown }): HumanDesignChart | null {
  const stored = parseStoredHumanDesign(profile.human_design)
  if (stored && !isHumanDesignStale(profile.human_design)) return stored
  return computeHumanDesign(profile)
}

/** Noon on `dateISO` in `timeZone`, as a UTC instant. */
export function plannerDayInstant(dateISO: string, timeZone: string): Date {
  const utcGuess = Date.parse(`${dateISO}T12:00:00Z`)
  const shown = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcGuess))
  const value = (type: Intl.DateTimeFormatPartTypes) => shown.find((part) => part.type === type)?.value ?? '00'
  const asUtc = Date.parse(`${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}:00Z`)
  return new Date(utcGuess - (asUtc - utcGuess))
}

export async function getHumanDesignWeather(
  supabaseUserId: string,
  instantOrDay: Date | { dateISO: string; timeZone: string } = new Date(),
): Promise<HumanDesignTransitWeather> {
  const admin = createAdminSupabase()
  const { data: profile } = await admin
    .from('user_profiles')
    .select(
      'human_design, birth_date, birth_time, birth_time_unknown, birth_tz, birth_lat, birth_lng',
    )
    .eq('id', supabaseUserId)
    .maybeSingle()

  const chart = profile ? resolveChart(profile) : null
  const instant =
    instantOrDay instanceof Date
      ? instantOrDay
      : instantOrDay.dateISO === todayISO(instantOrDay.timeZone)
        ? new Date()
        : plannerDayInstant(instantOrDay.dateISO, instantOrDay.timeZone)
  return calculateHumanDesignTransitWeather(instant, chart)
}
