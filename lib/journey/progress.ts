/**
 * Saved progress for the journeys (the year crossing and onboarding) and
 * dismissed notices. Pure: the account copy lives in ./progress-store and
 * the browser copy in components/journey/useJourneyProgress.
 */

export type JourneyData = Record<string, unknown>

export interface JourneyRecord {
  data: JourneyData
  /** ISO time of the last save. */
  savedAt: string
}

/** What the server knows: `stored` is false while the account can't keep progress (0084 not applied). */
export interface JourneySnapshot {
  stored: boolean
  record: JourneyRecord | null
}

export const MAX_JOURNEY_BYTES = 24_000

export const crossingKey = (year: number) => `crossing:${year}`
export const ONBOARDING_KEY = 'onboarding'
export const NOTICES_KEY = 'notices'

export function isJourneyKey(value: unknown): value is string {
  return typeof value === 'string' && /^(crossing:[0-9]{4}|onboarding|notices)$/.test(value)
}

export function isJourneyData(value: unknown): value is JourneyData {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function journeyFits(data: JourneyData): boolean {
  return new TextEncoder().encode(JSON.stringify(data)).length <= MAX_JOURNEY_BYTES
}

/** Browser storage is scoped to one member, so a shared device never mixes drafts. */
export const localJourneyKey = (owner: string, journey: string) => `kairos:journey:${owner}:${journey}`

export function parseRecord(raw: string | null): JourneyRecord | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<JourneyRecord> | null
    if (!value || !isJourneyData(value.data) || typeof value.savedAt !== 'string' || Number.isNaN(Date.parse(value.savedAt))) return null
    return { data: value.data, savedAt: value.savedAt }
  } catch {
    return null
  }
}

/** The newer of the account and browser copies. */
export function newestRecord(a: JourneyRecord | null, b: JourneyRecord | null): JourneyRecord | null {
  if (!a) return b
  if (!b) return a
  return Date.parse(b.savedAt) > Date.parse(a.savedAt) ? b : a
}

/** Dismissed notices: id → an ISO time (when it was dismissed, or when a snoozed one may return). */
export type Notices = Record<string, string>

export function readNotices(data: JourneyData | null | undefined): Notices {
  const out: Notices = {}
  if (!data) return out
  for (const [id, value] of Object.entries(data)) if (typeof value === 'string') out[id] = value
  return out
}

/** Both copies count, so a dismissal made on either device holds. The later value wins. */
export function mergeNotices(a: Notices, b: Notices): Notices {
  const out = { ...a }
  for (const [id, value] of Object.entries(b)) if (!out[id] || value > out[id]) out[id] = value
  return out
}

/** Keeps the newest entries so the record stays small. Lasting choices (`keep:`) are never dropped. */
export function trimNotices(notices: Notices, max = 150): Notices {
  const entries = Object.entries(notices)
  if (entries.length <= max) return notices
  const lasting = entries.filter(([id]) => id.startsWith('keep:'))
  const rest = entries.filter(([id]) => !id.startsWith('keep:')).sort((x, y) => y[1].localeCompare(x[1]))
  return Object.fromEntries([...lasting, ...rest.slice(0, Math.max(0, max - lasting.length))])
}

/** Small readers for untrusted saved drafts. */
export const text = (value: unknown, max = 2000): string => (typeof value === 'string' ? value.slice(0, max) : '')
export const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | null =>
  typeof value === 'string' && (options as readonly string[]).includes(value) ? (value as T) : null
