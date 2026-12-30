/**
 * The Slow Start: a free public card for the Mars retrograde of early 2027.
 * Pure and safe in the browser. The sky is fixed here and checked against the
 * app's ephemeris in slow-start.test.ts.
 */
import { ZODIAC_SIGNS, type ZodiacSign } from '@/types/blueprint'
import { escapeSvgText, wrapCardText } from '@/lib/reflections/share-card'
import { marketingCanonicalUrl } from '@/lib/marketing/public-site'

export const SLOW_START_PATH = '/slow-start'
export const SLOW_START_HEADLINE = 'Your 2027 can begin slowly.'

/** Dates are US Eastern, the same calendar days as UTC for all three. */
export const MARS_2027 = {
  stationsRetrograde: '2027-01-10',
  entersLeo: '2027-02-21',
  stationsDirect: '2027-04-01',
  startSign: 'Virgo',
  endSign: 'Leo',
} as const satisfies Record<string, string>

export const MIN_AGE = 13
export const MAX_AGE = 110
export const NOTE_MAX = 120

/** The homepage link and the April letter invitation run until Mars turns direct. */
export function isSlowStartSeason(now: Date = new Date()): boolean {
  return now.getTime() < Date.parse(`${MARS_2027.stationsDirect}T04:00:00Z`)
}

const HOUSES: readonly { area: string; prompt: string }[] = [
  { area: 'Self and presence', prompt: 'Which part of yourself would you like to come back to?' },
  { area: 'Money and worth', prompt: 'What do you already have that deserves another look?' },
  { area: 'Words and learning', prompt: 'Which conversation or idea is still waiting for you?' },
  { area: 'Home and roots', prompt: 'What would help home feel more like yours?' },
  { area: 'Play and creativity', prompt: 'What did you once make or play just for the joy of it?' },
  { area: 'Daily work and care', prompt: 'Which everyday habit could be gentler on you?' },
  { area: 'Close relationships', prompt: 'What is still unsaid between you and someone close?' },
  { area: 'Trust and shared ties', prompt: 'What shared tie or old feeling is asking for care?' },
  { area: 'Meaning and horizons', prompt: 'Which belief or faraway plan would you like to revisit?' },
  { area: 'Work in the world', prompt: 'Which piece of your work would benefit from a second pass?' },
  { area: 'Friends and hopes', prompt: 'Which friendship or shared hope would you like to tend?' },
  { area: 'Rest and inner life', prompt: 'What could you set down so there is more room to rest?' },
]

export type SignBasis = 'rising' | 'sun'

export interface YearWord {
  word: string
  theme: string
}

export interface SlowStartStretch {
  sign: ZodiacSign
  house: number
  dates: string
  area: string
  prompt: string
}

export interface SlowStartCard {
  sign: ZodiacSign
  basis: SignBasis
  signLabel: string
  stretches: [SlowStartStretch, SlowStartStretch]
  year: YearWord & { house: number; sign: ZodiacSign | null }
  lastTime: string
}

export function ordinalHouse(house: number): string {
  return `${house}${house === 1 ? 'st' : house === 2 ? 'nd' : house === 3 ? 'rd' : 'th'}`
}

export function wholeSignHouse(from: ZodiacSign, to: ZodiacSign): number {
  return ((ZODIAC_SIGNS.indexOf(to) - ZODIAC_SIGNS.indexOf(from) + 12) % 12) + 1
}

/** Annual profections: age 0 is the 1st house, and each birthday moves one on. */
export function profectionHouseForAge(age: number): number {
  return (age % 12) + 1
}

export function parseAge(value: string): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null
  const age = Number(value)
  return age >= MIN_AGE && age <= MAX_AGE ? age : null
}

function stretch(from: ZodiacSign, sign: ZodiacSign, dates: string): SlowStartStretch {
  const house = wholeSignHouse(from, sign)
  return { sign, house, dates, ...HOUSES[house - 1] }
}

/** `yearWords` holds the twelve profection words, 1st house first. */
export function buildSlowStartCard(
  input: { sign: ZodiacSign; basis: SignBasis; age: number },
  yearWords: readonly YearWord[],
): SlowStartCard {
  const { sign, basis, age } = input
  const first = stretch(sign, MARS_2027.startSign, 'January 10 to February 21')
  const second = stretch(sign, MARS_2027.endSign, 'February 21 to April 1')
  const house = profectionHouseForAge(age)
  return {
    sign,
    basis,
    signLabel: basis === 'rising' ? `${sign} rising` : `${sign} Sun`,
    stretches: [first, second],
    year: {
      ...yearWords[house - 1],
      house,
      // Profections are counted from the rising sign, so a Sun-based card names no sign here.
      sign: basis === 'rising' ? ZODIAC_SIGNS[(ZODIAC_SIGNS.indexOf(sign) + house - 1) % 12] : null,
    },
    lastTime: `Mars was last retrograde in Leo, your ${ordinalHouse(second.house)} house, from December 2024 into early January 2025. What were you working through then?`,
  }
}

export function houseHeading(s: SlowStartStretch): string {
  return `${s.sign} · ${ordinalHouse(s.house)} house`
}

export function yearWordLine(card: SlowStartCard): string {
  const where = `${ordinalHouse(card.year.house)} house${card.year.sign ? ` in ${card.year.sign}` : ''}`
  return `Your profection year is in the ${where} until your next birthday.`
}

export const SUN_BASIS_NOTE =
  'This card counts houses from your Sun sign. Houses counted from your rising sign may be different.'

// ── Share image ─────────────────────────────────────────────────────────────

export const SHARE_WIDTH = 1080
export const SHARE_HEIGHT = 1920

const SERIF = "Georgia,'Times New Roman',serif"
const SANS = 'Helvetica,Arial,sans-serif'

/** Control characters and lone surrogates would make the SVG unreadable. */
function cleanNote(note: string): string {
  return Array.from(note.replace(/[\u0000-\u001f\u007f-\u009f￾￿]/g, ' '))
    .filter((ch) => !/^[\ud800-\udfff]$/.test(ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NOTE_MAX)
    .replace(/[\ud800-\udbff]$/, '')
}

function text(x: number, y: number, value: string, o: { size: number; fill: string; serif?: boolean; italic?: boolean; bold?: boolean; spacing?: number }) {
  return `<text x="${x}" y="${y}" fill="${o.fill}" font-family="${o.serif ? SERIF : SANS}" font-size="${o.size}"${o.italic ? ' font-style="italic"' : ''}${o.bold ? ' font-weight="600"' : ''}${o.spacing ? ` letter-spacing="${o.spacing}"` : ''}>${escapeSvgText(value)}</text>`
}

/** A twelve-part wheel with the two houses Mars crosses lit. House 1 starts at the left and runs anticlockwise. */
export function wheelSegment(house: number, cx: number, cy: number, outer: number, inner: number): string {
  const at = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180
    return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy - r * Math.sin(a)).toFixed(1)}`
  }
  const from = 180 + (house - 1) * 30 + 1.5
  const to = from + 27
  return `M${at(from, outer)} A${outer} ${outer} 0 0 0 ${at(to, outer)} L${at(to, inner)} A${inner} ${inner} 0 0 1 ${at(from, inner)} Z`
}

export const MARS_COLORS = ['#e8875f', '#f0b37e'] as const

function shareStars(): string {
  let s = 2027
  const next = () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
  return Array.from({ length: 110 }, () => {
    const x = Math.round(next() * SHARE_WIDTH)
    const y = Math.round(next() * SHARE_HEIGHT)
    const r = (1 + next() * 2).toFixed(1)
    const o = (0.15 + next() * 0.4).toFixed(2)
    return x > 80 && x < 1000 && y > 150 && y < 1790 ? '' : `<circle cx="${x}" cy="${y}" r="${r}" fill="#e3e2ed" opacity="${o}"/>`
  }).join('')
}

/** Rough width of a character in ems, leaning wide so a note never runs off the card. */
function emWidth(ch: string): number {
  if (/[\u0300-\u036f\u200d\ufe0f]/.test(ch)) return 0
  if (/[ il.,:;'|!]/.test(ch)) return 0.35
  if (/[MW@%mw]/.test(ch)) return 1.1
  if (/[A-Z]/.test(ch)) return 0.85
  if (/[\u0000-\u024f\u2010-\u2027]/.test(ch)) return 0.62
  return 1.4
}

const textEms = (value: string) => Array.from(value).reduce((sum, ch) => sum + emWidth(ch), 0)

/** Lays a visitor's note out inside a box, shrinking the type until it fits. */
export function fitNote(note: string, width: number, height: number): { lines: string[]; size: number; leading: number } {
  for (let size = 36; ; size -= 2) {
    const limit = width / size
    const lines: string[] = []
    let line = ''
    for (const word of note.split(' ')) {
      const joined = line ? `${line} ${word}` : word
      if (textEms(joined) <= limit) {
        line = joined
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const ch of word) {
        if (line && textEms(line + ch) > limit) {
          lines.push(line)
          line = ''
        }
        line += ch
      }
    }
    if (line) lines.push(line)
    const leading = Math.round(size * 1.28)
    if (lines.length * leading <= height || size <= 16) return { lines, size, leading }
  }
}

/** Story-sized SVG. It never carries the age, and carries the note only when one is passed. */
export function slowStartShareSvg(card: SlowStartCard, note = ''): string {
  const left = 110
  const cleaned = cleanNote(note)
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_WIDTH}" height="${SHARE_HEIGHT}" viewBox="0 0 ${SHARE_WIDTH} ${SHARE_HEIGHT}">`,
    '<defs><radialGradient id="sky" cx="80%" cy="0%" r="100%"><stop offset="0%" stop-color="#3a2233"/><stop offset="45%" stop-color="#14121f"/><stop offset="100%" stop-color="#0a0c14"/></radialGradient>',
    '<radialGradient id="glow"><stop offset="0%" stop-color="#e8875f" stop-opacity=".35"/><stop offset="100%" stop-color="#e8875f" stop-opacity="0"/></radialGradient></defs>',
    `<rect width="${SHARE_WIDTH}" height="${SHARE_HEIGHT}" fill="url(#sky)"/>`,
    shareStars(),
    '<circle cx="830" cy="330" r="260" fill="url(#glow)"/>',
  ]
  for (let house = 1; house <= 12; house++) {
    const lit = card.stretches.findIndex((s) => s.house === house)
    parts.push(`<path d="${wheelSegment(house, 830, 330, 140, 100)}" fill="${lit >= 0 ? MARS_COLORS[lit] : '#e3e2ed'}" fill-opacity="${lit >= 0 ? 1 : 0.14}"/>`)
  }
  parts.push('<circle cx="830" cy="330" r="16" fill="#e8875f"/>')
  parts.push(text(left, 230, 'THE SLOW START', { size: 28, fill: '#f0b37e', bold: true, spacing: 6 }))
  parts.push(text(left, 340, 'My 2027 can', { size: 76, fill: '#f3f1fb', serif: true }))
  parts.push(text(left, 430, 'begin slowly.', { size: 76, fill: '#f3f1fb', serif: true }))
  parts.push(text(left, 540, `${card.signLabel} · Mars retrograde, January 10 to April 1`, { size: 32, fill: '#c9c6d8' }))

  let y = 660
  card.stretches.forEach((s, i) => {
    const lines = wrapCardText(s.prompt, 44)
    parts.push(`<rect x="${left}" y="${y - 34}" width="5" height="${130 + lines.length * 50}" rx="2.5" fill="${MARS_COLORS[i]}"/>`)
    parts.push(text(left + 40, y, `${houseHeading(s)} · ${s.dates}`, { size: 28, fill: MARS_COLORS[i], bold: true }))
    parts.push(text(left + 40, y + 70, s.area, { size: 54, fill: '#f3f1fb', serif: true }))
    lines.forEach((line, n) => parts.push(text(left + 40, y + 132 + n * 50, line, { size: 36, fill: '#dcd8ea', serif: true, italic: true })))
    y += 300
  })

  parts.push(`<rect x="${left}" y="${y - 60}" width="860" height="1.5" fill="#e3e2ed" opacity=".2"/>`)
  parts.push(text(left, y + 10, 'MY WORD UNTIL MY NEXT BIRTHDAY', { size: 26, fill: '#c9b6f6', bold: true, spacing: 4 }))
  parts.push(text(left, y + 110, card.year.word, { size: 88, fill: '#f3f1fb', serif: true }))
  y += 170
  if (cleaned) {
    y += 50
    parts.push(text(left, y, 'WHAT I AM RETURNING TO', { size: 26, fill: '#c9b6f6', bold: true, spacing: 4 }))
    const { lines, size, leading } = fitNote(cleaned, 860, 250)
    lines.forEach((line, n) => parts.push(text(left, y + 58 + n * leading, line, { size, fill: '#dcd8ea', serif: true })))
  } else {
    wrapCardText(`A season for ${card.year.theme}.`, 44).forEach((line, n) =>
      parts.push(text(left, y + n * 48, line, { size: 36, fill: '#dcd8ea', serif: true, italic: true })),
    )
  }
  if (card.basis === 'sun') parts.push(text(left, 1735, 'Houses counted from the Sun sign.', { size: 26, fill: '#a4a3b1' }))
  parts.push(text(left, 1790, marketingCanonicalUrl(SLOW_START_PATH).replace('https://www.', ''), { size: 30, fill: '#c9b6f6', bold: true }))
  parts.push('</svg>')
  return parts.join('')
}

// ── Calendar ────────────────────────────────────────────────────────────────

const icsText = (value: string) => value.replace(/[\\;,]/g, '\\$&')

/** Folds a content line at 75 octets, as iCalendar asks. */
function fold(line: string): string {
  const encoder = new TextEncoder()
  const out: string[] = []
  let current = ''
  let bytes = 0
  for (const ch of line) {
    const size = encoder.encode(ch).length
    if (bytes + size > 75) {
      out.push(current)
      current = ' '
      bytes = 1
    }
    current += ch
    bytes += size
  }
  out.push(current)
  return out.join('\r\n')
}

/** Two all-day events. The personal note stays out of the file. */
export function slowStartCalendar(card: SlowStartCard, stamp: Date): string {
  const [first, second] = card.stretches
  const dtstamp = stamp.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const compact = (date: string) => date.replaceAll('-', '')
  const event = (id: string, start: string, end: string, title: string, body: string) => [
    'BEGIN:VEVENT',
    `UID:slow-start-2027-${id}@kairosplanner.xyz`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${compact(start)}`,
    `DTEND;VALUE=DATE:${compact(end)}`,
    `SUMMARY:${icsText(title)}`,
    `DESCRIPTION:${icsText(body)}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ]
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kairos//Slow Start//EN',
    'CALSCALE:GREGORIAN',
    ...event('start', MARS_2027.stationsRetrograde, '2027-01-11', 'Mars turns retrograde: a slow start',
      `In your ${ordinalHouse(first.house)} house (${first.area.toLowerCase()}). ${first.prompt}`),
    ...event('end', MARS_2027.stationsDirect, '2027-04-02', 'Mars turns direct',
      `In your ${ordinalHouse(second.house)} house (${second.area.toLowerCase()}). A moment to look at what you returned to this season.`),
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n')
}
