/** Shared year: shapes, limits and wording used on the server and in the browser. */
import { BRAND } from '@/lib/brand'

export const MAX_OPEN_INVITES = 3
export const MAX_ACTIVE_SPACES = 4
export const INVITE_TTL_DAYS = 14
export const MAX_INTENTION = 280
export const MAX_NOTE_TITLE = 80
export const MAX_NOTE_BODY = 4000
export const MAX_WINDOW_DAYS = 92
export const MAX_WINDOWS = 5
export const INVITE_COOKIE = 'kiaros_shared_year_invite'

export const RELATIONSHIPS = ['partner', 'friend', 'cofounder'] as const
export type Relationship = (typeof RELATIONSHIPS)[number]

export const RELATIONSHIP_LABEL: Record<Relationship, string> = {
  partner: 'Partner',
  friend: 'Friend',
  cofounder: 'Cofounder',
}

export const PURPOSES = ['talk', 'begin', 'travel', 'rest', 'celebrate'] as const
export type Purpose = (typeof PURPOSES)[number]

export const PURPOSE_LABEL: Record<Purpose, string> = {
  talk: 'A conversation',
  begin: 'Starting something together',
  travel: 'Travel',
  rest: 'Rest together',
  celebrate: 'Marking an occasion',
}

export interface SharedTransit {
  title: string
  detail: string
  from: string
  to: string
}

export interface SharedConnection {
  title: string
  line: string
  reading: string
}

export interface WindowPersonReason {
  name: string
  reasons: string[]
}

export interface SharedWindow {
  from: string
  to: string
  days: number
  people: [WindowPersonReason, WindowPersonReason]
}

export interface SharedIntention {
  id: string
  userId: string
  body: string
  mine: boolean
}

export interface SharedNote {
  id: string
  userId: string
  entryDate: string
  title: string | null
  body: string
  mine: boolean
}

export interface SharedPersonSky {
  name: string
  mine: boolean
  transits: SharedTransit[]
}

export interface SharedSpaceView {
  id: string
  relationship: Relationship
  planYear: number
  otherName: string
  people: [SharedPersonSky, SharedPersonSky]
  connections: SharedConnection[]
  connectionNote: string
  intentions: SharedIntention[]
  notes: SharedNote[]
}

export interface OpenInviteView {
  id: string
  relationship: Relationship
  expiresAt: string
}

export interface JournalPick {
  id: string
  entryDate: string
  title: string | null
}

export const SHARE_DISCLOSURE = [
  'Each person\'s major calculated transits for the year, named in plain language. No birth date, time, place or raw chart.',
  'A few notable connections between the two charts, calculated from both charts on the server. The other person never sees the chart itself.',
  'Windows that suit both of you for a purpose and a date range you choose, with a plain reason for each person.',
  'Intentions either of you choose to add to this space.',
  'A journal entry only if its writer picks that entry. The space keeps a snapshot, and the writer can withdraw it.',
] as const

export const NEVER_SHARED = [
  'Birth date, birth time, birth place, or the raw chart',
  'Email address',
  'Journal entries that were not chosen',
  'Check-ins',
  'Plans, goals and Blueprint pages',
] as const

export function relationshipLabel(value: string): string {
  return RELATIONSHIP_LABEL[value as Relationship] ?? 'Someone'
}

export function invitePath(token: string): string {
  return `/shared-year/join/${token}`
}

export function sharedYearTitle(): string {
  return `A shared year`
}

export function sharedYearLede(): string {
  return `See two years of calculated sky side by side in ${BRAND.product}. Software records the transits. Interpretation stays modest.`
}

export function longDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`))
}

export function shortRange(from: string, to: string): string {
  if (from === to) return longDate(from)
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  const start = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${from}T12:00:00Z`))
  const end = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${to}T12:00:00Z`))
  return `${start} to ${end}`
}

const POINT_WORD: Record<string, string> = {
  Sun: 'Sun',
  Moon: 'Moon',
  Mercury: 'Mercury',
  Venus: 'Venus',
  Mars: 'Mars',
  Jupiter: 'Jupiter',
  Saturn: 'Saturn',
  Uranus: 'Uranus',
  Neptune: 'Neptune',
  Pluto: 'Pluto',
  Ascendant: 'rising',
  Midheaven: 'midheaven',
  NorthNode: 'North Node',
}

const ASPECT_WORD: Record<string, string> = {
  conjunction: 'meets',
  sextile: 'is in a sextile with',
  square: 'squares',
  trine: 'trines',
  opposition: 'opposes',
}

export function connectionLine(mine: boolean, myPoint: string, theirPoint: string, aspect: string, otherName: string): string {
  const left = mine ? `Your ${POINT_WORD[myPoint] ?? myPoint}` : `${otherName}'s ${POINT_WORD[myPoint] ?? myPoint}`
  const right = mine ? `${otherName}'s ${POINT_WORD[theirPoint] ?? theirPoint}` : `your ${POINT_WORD[theirPoint] ?? theirPoint}`
  return `${left} ${ASPECT_WORD[aspect] ?? 'meets'} ${right}`
}

const DOMAIN_PLAIN: Record<string, string> = {
  'Recognition and Identity': 'recognition and identity',
  'Emotional Attunement': 'emotional attunement',
  'Communication Current': 'communication',
  'Affection and Values': 'affection and values',
  'Desire and Momentum': 'desire and momentum',
  'Growth and Meaning': 'growth and meaning',
  'Commitment and Structure': 'commitment and structure',
  'Freedom and Change': 'freedom and change',
  'Imagination and Sensitivity': 'imagination and sensitivity',
  'Depth and Transformation': 'depth and transformation',
}

export function plainDomain(title: string): string {
  const key = title.replaceAll('&', 'and')
  return DOMAIN_PLAIN[key] ?? key.toLowerCase()
}

export function connectionReading(tone: string, domainTitle: string): string {
  const topic = plainDomain(domainTitle)
  if (tone === 'flowing') {
    return `Astrologers often read a flowing contact like this as ease around ${topic}.`
  }
  if (tone === 'growth_edge') {
    return `Astrologers often read a contact like this as a place where ${topic} asks for patience and a clear word.`
  }
  return `Astrologers often read a blended contact like this as two themes sitting close together around ${topic}.`
}

export function rewriteTransitTitle(title: string, mine: boolean, otherName: string): string {
  if (mine) return title
  return title.replace(/\byour\b/g, `${otherName}'s`).replace(/\bYour\b/g, `${otherName}'s`)
}
