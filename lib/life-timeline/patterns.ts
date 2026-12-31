/**
 * Optional derived notes from check-ins and plans. Only built when consent
 * allows those sources. Counts and averages, never a causal claim.
 */

export interface CheckInRow {
  log_date: string
  energy_level: number | null
  mood_tag: string | null
}

export interface PlanRow {
  item_date: string
  title: string
  completed_at: string | null
}

export interface DerivedNotes {
  checkIns: { days: number; meanEnergy: number | null; commonMood: string | null } | null
  plans: { items: number; completed: number } | null
}

export function deriveNotes(opts: {
  checkIns: CheckInRow[]
  plans: PlanRow[]
  allowCheckIns: boolean
  allowPlans: boolean
}): DerivedNotes {
  let checkIns: DerivedNotes['checkIns'] = null
  if (opts.allowCheckIns && opts.checkIns.length > 0) {
    const energies = opts.checkIns.map((r) => r.energy_level).filter((n): n is number => typeof n === 'number')
    const moods = new Map<string, number>()
    for (const row of opts.checkIns) {
      if (!row.mood_tag) continue
      moods.set(row.mood_tag, (moods.get(row.mood_tag) ?? 0) + 1)
    }
    let commonMood: string | null = null
    let best = 0
    for (const [mood, count] of moods) {
      if (count > best) {
        best = count
        commonMood = mood
      }
    }
    checkIns = {
      days: opts.checkIns.length,
      meanEnergy: energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null,
      commonMood,
    }
  }

  let plans: DerivedNotes['plans'] = null
  if (opts.allowPlans && opts.plans.length > 0) {
    plans = {
      items: opts.plans.length,
      completed: opts.plans.filter((p) => p.completed_at).length,
    }
  }

  return { checkIns, plans }
}
