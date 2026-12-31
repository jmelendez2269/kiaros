/**
 * RFC 5545 writer: CRLF, TEXT escaping, 75-octet folding, stable UIDs.
 */
import { BRAND } from '@/lib/brand'
import { addDays } from '@/lib/sky-cycles/detect'
import { calendarName, type FeedEvent } from './model'

const encoder = new TextEncoder()

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\n|\r/g, '\\n')
}

/** Fold a content line so each physical line is at most 75 octets. */
export function foldIcsLine(line: string): string {
  const bytes = encoder.encode(line)
  if (bytes.length <= 75) return line

  const parts: string[] = []
  let offset = 0
  let first = true
  while (offset < bytes.length) {
    const budget = first ? 75 : 74
    let end = Math.min(offset + budget, bytes.length)
    while (end > offset && (bytes[end] & 0b1100_0000) === 0b1000_0000) end -= 1
    if (end === offset) end = Math.min(offset + budget, bytes.length)
    const chunk = new TextDecoder().decode(bytes.subarray(offset, end))
    parts.push(first ? chunk : ` ${chunk}`)
    offset = end
    first = false
  }
  return parts.join('\r\n')
}

function stampUtc(stamp: Date): string {
  return stamp.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
}

function dateValue(iso: string): string {
  return iso.replaceAll('-', '')
}

function eventLines(event: FeedEvent, stamp: Date, alarm: boolean): string[] {
  const endExclusive = addDays(event.endDate, 1)
  const lines = [
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${stampUtc(stamp)}`,
    `DTSTART;VALUE=DATE:${dateValue(event.startDate)}`,
    `DTEND;VALUE=DATE:${dateValue(endExclusive)}`,
    `SUMMARY:${escapeIcsText(event.summary)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    'TRANSP:TRANSPARENT',
  ]
  if (alarm) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(event.summary)}`,
      'TRIGGER:-P1D',
      'END:VALARM',
    )
  }
  lines.push('END:VEVENT')
  return lines
}

export function buildCalendarIcs(input: {
  events: FeedEvent[]
  alarmUids: ReadonlySet<string>
  timeZone: string
  stamp: Date
}): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${BRAND.product}//Calendar feed//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName())}`,
    `X-WR-TIMEZONE:${escapeIcsText(input.timeZone)}`,
  ]
  for (const event of input.events) {
    lines.push(...eventLines(event, input.stamp, input.alarmUids.has(event.uid)))
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}
