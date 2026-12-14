/**
 * The goal review for the year ahead: each goal came true, is still
 * unfolding, changed shape (new words) or has done its work. Choices are kept
 * apart from the goal itself, so the current year stays exactly as it is
 * until the year turns. The same choices are made on Look Ahead (November)
 * and in the threshold's look back (December and January).
 *
 * Stored values: complete (came true), carry (still unfolding),
 * reshape (changed shape), release (done its work).
 */

import { getAreaDefinition } from '@/lib/areas'
import { ordinal } from './sky'

export const GOAL_CHOICES = ['complete', 'carry', 'reshape', 'release'] as const
export type GoalChoice = (typeof GOAL_CHOICES)[number]

export const MAX_RESHAPED_TITLE = 200

/** How each choice reads to the member: none of them is a failure. */
export const GOAL_CHOICE_COPY: Record<GoalChoice, { label: string; hint: string }> = {
  complete: { label: 'It came true', hint: 'Honoured and complete. It isn’t planned again.' },
  carry: { label: 'Still unfolding', hint: 'It comes with you as it is.' },
  reshape: { label: 'It changed shape', hint: 'It comes with you in new words.' },
  release: { label: 'It’s done its work', hint: 'Set down with thanks. Letting go is a complete answer.' },
}

export function isGoalChoice(value: unknown): value is GoalChoice {
  return typeof value === 'string' && (GOAL_CHOICES as readonly string[]).includes(value)
}

export interface ReviewGoal {
  id: string
  title: string
  areaName: string
  /** e.g. "Health & Wellness · 6th house", or the area name alone. */
  areaLabel: string
  status: 'active' | 'paused'
  choice: GoalChoice | null
  reshapedTitle: string | null
}

export interface GoalReview {
  year: number
  goals: ReviewGoal[]
  /** False until the table that keeps the choices exists. */
  canSave: boolean
}

export function areaLabel(areaName: string): string {
  const house = getAreaDefinition(areaName).primaryHouses[0]
  return house ? `${areaName} · ${ordinal(house)} house` : areaName
}

/** Validates a save request. Returns the clean value, or an error message for the member. */
export function parseGoalChoice(body: unknown):
  | { ok: true; value: { goalId: string; year: number; choice: GoalChoice; reshapedTitle: string | null } }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid request.' }
  const { goalId, year, choice, reshapedTitle } = body as Record<string, unknown>
  if (typeof goalId !== 'string' || !/^[0-9a-f-]{36}$/i.test(goalId)) return { ok: false, error: 'Unknown goal.' }
  if (typeof year !== 'number' || !Number.isInteger(year)) return { ok: false, error: 'Unknown year.' }
  if (!isGoalChoice(choice)) return { ok: false, error: 'Choose one of the four answers for this goal.' }
  if (choice !== 'reshape') return { ok: true, value: { goalId, year, choice, reshapedTitle: null } }
  const title = typeof reshapedTitle === 'string' ? reshapedTitle.trim() : ''
  if (title.length > MAX_RESHAPED_TITLE) return { ok: false, error: 'That is a little long. Try a shorter line.' }
  return { ok: true, value: { goalId, year, choice, reshapedTitle: title || null } }
}
