/** Practice shapes, limits and calendar files. No AI, and nothing here feeds Insights or Stelloquy. */
import { BRAND } from '@/lib/brand'

export const MAX_NAME = 80
export const MAX_BIO = 400
export const MAX_URL = 500
export const MAX_TITLE = 120
export const MAX_THEME = 80
export const MAX_THEMES = 8
export const MAX_MOMENT_BODY = 2000
export const MAX_NOTE = 4000
export const MAX_COVERING = 2000
export const MAX_GUIDE_BODY = 4000
export const MAX_OPT_NOTE = 2000
export const MAX_SPACES = 50
export const MAX_MOMENTS = 40
export const MAX_GUIDES = 12
export const MAX_ENTRIES = 60
export const INVITE_DAYS = 14

export type SpaceStatus = 'open' | 'ended'

export type PracticeStatus = 'pending' | 'approved' | 'declined' | 'suspended'

export interface PracticeProfile {
  id: string
  user_id: string
  display_name: string
  approved_name: string | null
  pending_name: string | null
  bio: string
  website_url: string | null
  referral_code: string
  status: PracticeStatus
}

export interface PracticeSpace {
  id: string
  user_id: string
  client_user_id: string | null
  title: string
  themes: string[]
  status: SpaceStatus
  ended_at: string | null
  created_at: string
}

export interface PracticeMoment {
  id: string
  space_id: string
  occurs_on: string
  title: string
  body: string
}

export interface PracticeNote {
  id: string
  moment_id: string
  body: string
  updated_at: string
}

export interface PracticeInvite {
  id: string
  space_id: string
  expires_at: string
  used_at: string | null
  created_at: string
}

export interface PracticeRecapItem {
  id: string
  occurs_on: string
  moment_title: string
  note_body: string
}

export interface PracticeRecap {
  id: string
  covering_note: string
  sent_at: string
  items: PracticeRecapItem[]
}

export interface PracticeGuide {
  id: string
  title: string
  credit: string
  original_url: string
  plan_year: number
  share_code: string
  published_at: string | null
  taken_down_at: string | null
}

export interface PracticeGuideEntry {
  id: string
  occurs_on: string
  title: string
  body: string
}

export function longDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T12:00:00Z`))
}

export function upcomingMoments<T extends { occurs_on: string }>(rows: T[], today: string): T[] {
  return rows.filter((r) => r.occurs_on >= today)
}

function escapeIcs(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[;,]/g, '\\$&')
}

function stampUtc(stamp: Date): string {
  return stamp.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
}

function nextDay(iso: string): string {
  return new Date(Date.parse(`${iso}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
}

/** All-day dates for a calendar app. Private notes never go in the file. */
export function practiceCalendarFile(
  events: Array<{ id: string; occurs_on: string; title: string; body?: string }>,
  stamp: Date,
  calendarName: string,
): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${BRAND.product}//Practice//EN`,
    `X-WR-CALNAME:${escapeIcs(calendarName)}`,
  ]
  for (const event of events) {
    const day = event.occurs_on.replaceAll('-', '')
    lines.push(
      'BEGIN:VEVENT',
      `UID:practice-${event.id}@kairos`,
      `DTSTAMP:${stampUtc(stamp)}`,
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${nextDay(event.occurs_on).replaceAll('-', '')}`,
      `SUMMARY:${escapeIcs(event.title)}`,
    )
    if (event.body?.trim()) lines.push(`DESCRIPTION:${escapeIcs(event.body.trim())}`)
    lines.push('TRANSP:TRANSPARENT', 'END:VEVENT')
  }
  lines.push('END:VCALENDAR', '')
  return lines.join('\r\n')
}

export function referralPath(code: string): string {
  return `/forecasts/practice/r/${code}`
}

export function guidePath(code: string): string {
  return `/forecasts/practice/g/${code}`
}

export function invitePath(token: string): string {
  return `/forecasts/practice/invite/${token}`
}
