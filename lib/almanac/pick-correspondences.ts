/**
 * pick-correspondences.ts
 *
 * Chooses which correspondences to show for a moment, from the whole synced
 * Prismarium feed. Deterministic and explainable: every pick carries the
 * reasons it matched, and the same inputs always give the same picks.
 *
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 1b, "Picker").
 */

import type { ZodiacSign } from '../../types/blueprint.ts'
import type { CorrespondenceBucket, FeedCaution } from '../../types/correspondence-feed.ts'
import type { PlanetaryHourRuler } from '../planetary/planetary-hours.ts'
import { TIMING_INTENTIONS, type TimingIntentionId } from '../timing/intentions.ts'
import type { MoonPhaseDirection } from './good-for.ts'

export interface PickCandidate {
  id: string
  name: string
  bucket: CorrespondenceBucket
  teaser: string
  cautions: FeedCaution[]
  planets: string[]
  signs: string[]
  intentions: string[]
  entryUrl: string
}

export interface PickContext {
  dayRuler: PlanetaryHourRuler
  moonSign: ZodiacSign
  phase: MoonPhaseDirection
  /** Task kinds the day favours (from getGoodFor). */
  favouredIntentions?: TimingIntentionId[]
  /** Planets in the user's current active transits. */
  transitPlanets?: string[]
  /** Find a good time: the task's kind and the chosen window's hour ruler. */
  task?: { intention: TimingIntentionId; windowPlanet?: PlanetaryHourRuler }
  /** Rotation seed, e.g. `${date}:${userId}`, so ties vary by day and person. */
  seed: string
  buckets?: CorrespondenceBucket[]
}

export interface Pick {
  bucket: CorrespondenceBucket
  item: PickCandidate
  /** Short reasons, most important first: "Mars's day", "Moon in Virgo", "good for clearing out". */
  why: string[]
}

const DEFAULT_BUCKETS: CorrespondenceBucket[] = ['colour', 'stone', 'herb']
/** Below this, nothing fits well enough to show; the strip hides that bucket. */
export const MIN_PICK_SCORE = 3

const PHASE_WORD: Record<MoonPhaseDirection, string> = {
  dark: 'the dark Moon',
  waxing: 'the waxing Moon',
  full: 'the full Moon',
  waning: 'the waning Moon',
}

/** FNV-1a, for stable tie-breaking. */
function hash(value: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function slugsFor(ids: TimingIntentionId[]): Map<string, TimingIntentionId> {
  const out = new Map<string, TimingIntentionId>()
  for (const id of ids) {
    const intention = TIMING_INTENTIONS.find((i) => i.id === id)
    for (const slug of intention?.prismariumIntentions ?? []) if (!out.has(slug)) out.set(slug, id)
  }
  return out
}

export function scoreCandidate(c: PickCandidate, ctx: PickContext): { score: number; why: string[] } {
  let score = 0
  const why: string[] = []

  if (ctx.task) {
    const taskSlugs = slugsFor([ctx.task.intention])
    const label = TIMING_INTENTIONS.find((i) => i.id === ctx.task!.intention)?.label
    if (c.intentions.some((s) => taskSlugs.has(s))) {
      score += 3
      if (label) why.push(`for ${label}`)
    }
    if (ctx.task.windowPlanet && c.planets.includes(ctx.task.windowPlanet)) {
      score += 2
      why.push(`${ctx.task.windowPlanet} hour`)
    }
  }
  if (c.planets.includes(ctx.dayRuler)) {
    score += 3
    why.push(`${ctx.dayRuler}'s day`)
  }
  if (c.signs.includes(ctx.moonSign)) {
    score += 2
    why.push(`Moon in ${ctx.moonSign}`)
  }
  const favoured = slugsFor(ctx.favouredIntentions ?? [])
  const favouredHit = c.intentions.map((s) => favoured.get(s)).find(Boolean)
  if (favouredHit) {
    score += 2
    const label = TIMING_INTENTIONS.find((i) => i.id === favouredHit)?.label
    why.push(label ? `${PHASE_WORD[ctx.phase]}, good to ${label}` : PHASE_WORD[ctx.phase])
  }
  const transit = (ctx.transitPlanets ?? []).find((p) => p !== ctx.dayRuler && c.planets.includes(p))
  if (transit) {
    score += 1
    why.push(`${transit} is active in your chart`)
  }
  return { score, why }
}

export function pickCorrespondences(candidates: PickCandidate[], ctx: PickContext): Pick[] {
  const picks: Pick[] = []
  for (const bucket of ctx.buckets ?? DEFAULT_BUCKETS) {
    let best: { item: PickCandidate; score: number; why: string[]; tie: number } | null = null
    for (const item of candidates) {
      if (item.bucket !== bucket) continue
      const { score, why } = scoreCandidate(item, ctx)
      if (score < MIN_PICK_SCORE) continue
      const tie = hash(`${ctx.seed}:${item.id}`)
      if (!best || score > best.score || (score === best.score && tie < best.tie)) best = { item, score, why, tie }
    }
    if (best) picks.push({ bucket, item: best.item, why: best.why.slice(0, 3) })
  }
  return picks
}
