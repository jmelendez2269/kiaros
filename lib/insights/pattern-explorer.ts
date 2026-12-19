import { addDays } from '../reflections/periods'
import { patternTitle } from './pattern-sky'

export const themes = {
  Creativity:
    /\b(art|artist|creative|creativity|creatively|creating|create|painting|studio|paint|drawing|draw|ink|print(?:ing|s)?|press|gallery|linseed|design(?:er)?)\b/i,
  Work: /\b(work(?:ing|ed)?|client[s]?|contract|job|career|manager|deadline[s]?|salary|boss|budget|offer|office|business|overtime|commute|project)\b/i,
  Relationships:
    /\b(friend[s]?|family|partner|relationship[s]?|mother|father|sister|brother|husband|wife|love|dating|together|community)\b/i,
  Boundaries:
    /\b(boundar(?:y|ies)|declin(?:e|ed)|protect(?:ed|ing)?|say no|said no|turn(?:ed|ing)? down|overcommit\w*|extra work|own space|time off|limit[s]?)\b/i,
  Energy: /\b(energ\w*|rest|sleep|tired|exhaust\w*|fatigue|awake|drained)\b/i,
  Emotions:
    /\b(feel\w*|felt|mood|emotion\w*|afraid|anxious|sad|happy|curious|grateful|grounded|uncertain|relieved|restless|anger|joy)\b/i,
}
export type Theme = keyof typeof themes
export const categories = Object.keys(themes) as Theme[]
export type RecordCard = {
  id: string
  day: string
  source: 'Journal' | 'Conversation' | 'Check-in'
  title: string
  excerpt: string
  sky: string
  mood: string | null
  energy: number | null
  patterns: string[]
  themes: Theme[]
}
export type PatternCard = {
  id: string
  type: string
  key: string
  next: string | null
  active: boolean
  count: number
  reading: string
  voice: string | null
  pending: boolean
}
export function classify(text: string) {
  return categories.filter((k) => themes[k].test(text))
}
export function findRecords(records: RecordCard[], query: string) {
  if (/\b(this way|like this|same mood)\b/i.test(query)) {
    const last = records.find((r) => r.mood)
    return last ? records.filter((r) => r.day < last.day && r.mood === last.mood) : []
  }
  const words = (query.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).filter(
    (w) =>
      !/^(i|a|an|in|on|my|me|at|do|did|am|and|it|to|feel|felt|have|had|this|before|the|under|during|certain|set|most|more|show|about|successfully|what|where|when|was|how|has|is|were|last|time|way|happening|can|you|transits?)$/.test(
        w,
      ),
  )
  if (!words.length) return []
  const intents = classify(words.join(' '))
  const literal = words.filter((w) => !classify(w).length)
  const low = /\b(low|lower|lowest|tired|exhausted)\b/i.test(query)
  const high = /\b(high|higher|highest|most energy|energetic)\b/i.test(query)
  return records
    .flatMap((r) => {
      const text = [r.title, r.excerpt, r.sky, r.mood].join(' ').toLowerCase()
      const terms = new Set(text.match(/[\p{L}\d]+/gu) ?? [])
      const hits = words.filter((w) => terms.has(w)).length
      const energy = r.energy !== null && (low ? r.energy <= 2 : high ? r.energy >= 4 : false)
      if ((low || high) && r.energy !== null && !energy) return []
      if ((low || high) && !energy && !hits) return []
      if (!hits && !energy && !intents.some((t) => r.themes.includes(t))) return []
      if (literal.length && !literal.some((w) => terms.has(w)) && !energy && !(!intents.length && hits))
        return []
      return [{ r, score: hits * 2 + Number(energy) + Number(intents.some((t) => r.themes.includes(t))) }]
    })
    .sort((a, b) => b.score - a.score || b.r.day.localeCompare(a.r.day))
    .map((v) => v.r)
}
const signs: Record<string, string> = {
  Aries: 'initiative and independence',
  Taurus: 'comfort and stability',
  Gemini: 'conversation and curiosity',
  Cancer: 'belonging and care',
  Leo: 'play and creative expression',
  Virgo: 'small details and practical care',
  Libra: 'balance and relationships',
  Scorpio: 'privacy and emotional depth',
  Sagittarius: 'exploration and perspective',
  Capricorn: 'responsibility and long-term goals',
  Aquarius: 'community and independence',
  Pisces: 'imagination, sensitivity and compassion',
}
const phases: Record<string, string> = {
  New: 'setting an intention',
  'Waxing Crescent': 'taking a first small step',
  'First Quarter': 'making a choice',
  'Waxing Gibbous': 'refining plans',
  Full: 'seeing what has come to light',
  'Waning Gibbous': 'sharing what you learned',
  'Last Quarter': 'reconsidering commitments',
  'Waning Crescent': 'resting before a new cycle',
}
const aspects: Record<string, string> = {
  trine: 'ease',
  square: 'tension',
  opposition: 'balancing competing needs',
  sextile: 'opportunity',
  conjunction: 'combined influences',
}
export function meaning(type: string, key: string) {
  if (type === 'lunar_sign')
    return (
      'The Moon moves through each zodiac sign for about two or three days. Astrologers associate ' +
      key +
      ' with ' +
      (signs[key] ?? 'a particular emotional tone') +
      '.'
    )
  if (type === 'lunar_phase')
    return (
      'A Moon phase describes how much of the sunlit Moon we see. Astrologers associate the ' +
      patternTitle(type, key) +
      ' with ' +
      (phases[key] ?? 'reflection') +
      '.'
    )
  if (type === 'retrograde')
    return (
      key +
      ' appears to move backwards from Earth. Astrologers treat this as a time to revisit ' +
      (key === 'Mercury' ? 'messages, plans and agreements.' : 'earlier decisions.')
    )
  const [planet, angle, natal] = key.split(':')
  return (
    'A ' +
    angle +
    ' is an angle between ' +
    planet +
    ' in the sky and the position of ' +
    natal +
    ' at your birth. Astrologers read it as a symbol of ' +
    (aspects[angle] ?? 'interaction') +
    '.'
  )
}
// Skip the remainder of any window already underway.
export function nextWindow(today: string, matches: (day: string) => boolean, horizon = 400) {
  let active = matches(today)
  for (let i = 1; i <= horizon; i++) {
    const day = addDays(today, i)
    const now = matches(day)
    if (now && !active) return day
    active = now
  }
  return null
}
export function calendarFile(p: PatternCard, alarm: boolean, stamp: Date) {
  if (!p.next) return ''
  const date = (s: string) => s.replaceAll('-', '')
  const title = patternTitle(p.type, p.key)
    .replace(/[\r\n]/g, ' ')
    .replace(/[\\;,]/g, '\\$&')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kairos//Patterns//EN',
    'BEGIN:VEVENT',
    'UID:' + p.id + '-' + date(p.next) + '@kairos',
    'DTSTAMP:' + stamp.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z',
    'DTSTART;VALUE=DATE:' + date(p.next),
    'DTEND;VALUE=DATE:' + date(addDays(p.next, 1)),
    'SUMMARY:' + title,
    'TRANSP:TRANSPARENT',
    ...(alarm
      ? ['BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + title + ' tomorrow', 'END:VALARM']
      : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
