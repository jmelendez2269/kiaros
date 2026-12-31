import { classifyTaskTitle, type TimingIntentionId } from './intentions'
import { looksMedical } from './medical'
import { PAGE } from './copy'
import { MAX_RANGE_DAYS, daysBetween, parseIntention } from './model'

type Result<T> = { success: true; data: T } | { success: false; error: string }

export function resolveSearch(input: {
  intention?: string
  title?: string
  from: string
  to: string
  today: string
}): Result<{ intentionId: TimingIntentionId; title: string; classifiedFromTitle: boolean; from: string; to: string }> {
  const title = (input.title ?? '').trim()
  if (title && looksMedical(title)) {
    return { success: false, error: PAGE.medicalBody }
  }
  let intentionId = parseIntention(input.intention)
  let classifiedFromTitle = false
  if (!intentionId && title) {
    intentionId = classifyTaskTitle(title)
    classifiedFromTitle = !!intentionId
  }
  if (!intentionId) return { success: false, error: PAGE.badIntention }
  let from = input.from
  const to = input.to
  if (from < input.today) from = input.today
  if (to < from) return { success: false, error: PAGE.badRange }
  if (daysBetween(from, to) + 1 > MAX_RANGE_DAYS) return { success: false, error: PAGE.badRange }
  return { success: true, data: { intentionId, title, classifiedFromTitle, from, to } }
}
