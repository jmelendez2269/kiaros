/** Calendar feed shapes shared by the server and the browser. */
import { BRAND } from '@/lib/brand'

export const WINDOW_DAYS_BACK = 14
export const WINDOW_DAYS_AHEAD = 180
export const MAX_EVENTS = 400
export const MAX_PLANNER_ITEMS = 120
export const MAX_ALARMS_PER_MONTH = 2
export const TOKEN_BYTES = 32
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/

export const LAYER_KEYS = [
  'include_personal_transits',
  'include_moons',
  'include_eclipses_stations',
  'include_rest_weeks',
  'include_planner_items',
  'include_reminders',
] as const

export type LayerKey = (typeof LAYER_KEYS)[number]

export interface CalendarFeedSettings {
  id: string
  enabled: boolean
  include_personal_transits: boolean
  include_moons: boolean
  include_eclipses_stations: boolean
  include_rest_weeks: boolean
  include_planner_items: boolean
  include_reminders: boolean
  created_at: string
  updated_at: string
  rotated_at: string | null
}

export const DEFAULT_LAYERS: Record<LayerKey, boolean> = {
  include_personal_transits: true,
  include_moons: true,
  include_eclipses_stations: true,
  include_rest_weeks: true,
  include_planner_items: false,
  include_reminders: false,
}

export const SETTINGS_COLUMNS =
  'id, enabled, include_personal_transits, include_moons, include_eclipses_stations, include_rest_weeks, include_planner_items, include_reminders, created_at, updated_at, rotated_at'

export type FeedEventKind =
  | 'personal_transit'
  | 'moon'
  | 'eclipse'
  | 'station'
  | 'rest_week'
  | 'planner'

export interface FeedEvent {
  uid: string
  kind: FeedEventKind
  startDate: string
  endDate: string
  summary: string
  description: string
  /** Higher is more significant. Used only when reminders are on. */
  significance: number
}

export function calendarName(): string {
  return `${BRAND.product} sky`
}

export function parseFeedToken(raw: string): string | null {
  const token = raw.endsWith('.ics') ? raw.slice(0, -4) : raw
  return TOKEN_PATTERN.test(token) ? token : null
}

export function localDateFromUtc(date: string, time: string, timeZone: string): string {
  const ms = Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`)
  if (!Number.isFinite(ms)) return date
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms))
}

export function overlapsWindow(start: string, end: string, from: string, to: string): boolean {
  return start <= to && end >= from
}

export function feedUrls(origin: string, token: string): { https: string; webcal: string; google: string } {
  const base = origin.replace(/\/$/, '')
  const https = `${base}/api/calendar-feed/${token}`
  const webcal = https.replace(/^https:/i, 'webcal:').replace(/^http:/i, 'webcal:')
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(https)}`
  return { https, webcal, google }
}
