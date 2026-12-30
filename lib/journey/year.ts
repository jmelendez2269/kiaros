/** The year a journey shows, as plain data the browser can draw. Built on the server in ./build-year. */

export type JourneyEventKind = 'eclipse' | 'retrograde' | 'slow' | 'personal'

export interface JourneyEvent {
  id: string
  kind: JourneyEventKind
  glyph: string
  title: string
  /** "Feb 6" or "Feb 9 to Mar 3". */
  when: string
  start: string
  /** Percent of the year, 0 to 100. `to` equals `from` for a single day. */
  from: number
  to: number
  /** The part of life it touches, e.g. "Partnership". */
  life: string | null
  /** "Your 7th house". */
  house: string | null
  meaning: string
  goals: string[]
}

export interface JourneyFocus {
  house: number
  label: string
  topic: string
  reasons: string[]
  lead: string
  goals: string[]
  /** A word and a way into a vision, offered as starting points. */
  word: string
  vision: string
  release: string | null
}

export interface AreaTiming {
  slug: string
  name: string
  summary: string
  /** "Jupiter from Jun 30" */
  timing: string
  lead: string
}

export interface JourneyYear {
  year: number
  /** 'solar': no birth time, so houses are counted from the Sun. 'none': no chart. */
  basis: 'chart' | 'solar' | 'none'
  events: JourneyEvent[]
  focus: JourneyFocus[]
  areas: AreaTiming[]
  /** A few sentences reading the year's sky. */
  reading: string
  /** True when only a glimpse is shown. */
  glimpse: boolean
}

export const KIND_LABEL: Record<JourneyEventKind, string> = {
  eclipse: 'Eclipses',
  retrograde: 'Retrogrades',
  slow: 'Slow planets',
  personal: 'Your chart',
}

export interface JourneyForecast {
  id: string
  title: string
  astrologer: string
  /** Whether its topics have been read. */
  read: boolean
}

/** A smaller look for members without a planner: a few moments and one part of life. */
export function glimpseOf(year: JourneyYear): JourneyYear {
  const pick = (kind: JourneyEventKind, n: number) => year.events.filter((e) => e.kind === kind).slice(0, n)
  const events = [...pick('eclipse', 1), ...pick('retrograde', 1), ...pick('slow', 1)].sort((a, b) => a.from - b.from)
  return { ...year, events, focus: year.focus.slice(0, 1), areas: [], glimpse: true }
}
