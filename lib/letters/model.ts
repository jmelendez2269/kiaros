/** Sealed letters: shapes and wording shared by the server and the browser. */
import { BRAND } from '@/lib/brand'

export const SKY_KINDS = ['moon', 'lunation', 'same_lunation', 'sun', 'eclipse', 'jupiter', 'saturn'] as const
export type SkyKind = (typeof SKY_KINDS)[number]

export interface OpeningSky { kind: SkyKind; label: string; detail: string; opensOn: string }

export const MAX_TITLE = 80
export const MAX_BODY = 10000

export interface Letter {
  id: string
  title: string | null
  sealed_on: string
  sealed_sky: string
  opens_on: string
  opens_under: string
  opened_at: string | null
  /** Present only once opened. */
  body: string | null
}

export type LetterState = 'sealed' | 'ready' | 'open'
export function letterState(l: Pick<Letter, 'opens_on' | 'opened_at'>, today: string): LetterState {
  return l.opened_at ? 'open' : l.opens_on <= today ? 'ready' : 'sealed'
}

export function longDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`))
}

export function waitLabel(from: string, to: string): string {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
  const say = (n: number, unit: string) => `in ${n === 1 ? '' : 'about '}${n === 1 ? (unit === 'year' ? 'a' : 'one') : n} ${unit}${n === 1 ? '' : 's'}`
  if (days < 60) return `in ${days} days`
  if (days < 330) return say(Math.round(days / 30.44), 'month')
  return say(Math.round(days / 365.25), 'year')
}

/** A reminder for the member's own calendar. It carries nothing they wrote. */
export function letterCalendarFile(l: Pick<Letter, 'id' | 'opens_on' | 'opens_under'>, stamp: Date): string {
  const d = (s: string) => s.replaceAll('-', '')
  const end = new Date(Date.parse(`${l.opens_on}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const title = `A letter in ${BRAND.product} is ready to open`
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kairos//Letters//EN', 'BEGIN:VEVENT',
    `UID:letter-${l.id}@kairos`, `DTSTAMP:${stamp.toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    `DTSTART;VALUE=DATE:${d(l.opens_on)}`, `DTEND;VALUE=DATE:${d(end)}`, `SUMMARY:${title}`,
    `DESCRIPTION:${l.opens_under.replace(/[\\;,]/g, '\\$&')}`, 'TRANSP:TRANSPARENT',
    'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
}
