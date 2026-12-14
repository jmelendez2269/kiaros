/**
 * The threshold look back: a short reading of what one intention or goal
 * looked like in the member's closing year. Assembled fresh per request; the
 * response is parsed in threshold-look-back-generator.ts.
 */

import { BRAND } from '@/lib/brand'

export interface ThresholdLookBackSources {
  priorYear: number
  planYear: number
  /** e.g. "Your vision for 2026", "A goal in Health & Wellness". */
  label: string
  kind: 'word' | 'vision' | 'release' | 'goal'
  /** The member's own words for it. */
  text: string
  /** Records that may speak to it (shared with Insights only), oldest first. */
  records: Array<{ date: string; kind: string; title: string; text: string }>
  /** How much they recorded in the year at all, so a quiet item isn't read as neglect. */
  recordedDays: number
  /** Personal transits of the closing year, longest first. */
  sky: Array<{ title: string; subtitle: string; start: string; end: string; theme?: string }>
  bigThree: { sun: string; moon: string; rising: string | null } | null
}

const KIND_GUIDE: Record<ThresholdLookBackSources['kind'], string> = {
  word: 'It is a single word they chose to come back to through the year. Notice where its spirit showed up, in their words or in the sky, without claiming they lived up to it or fell short.',
  vision: 'It is the vision they set for the year. Notice what moved toward it, what shifted shape, and what the year asked of them instead. Never measure progress or call it unfinished.',
  release: 'It is something they set out to let go of. Notice signs of loosening, of returning, of making peace. Letting go is rarely a straight line; a return is not a failure.',
  goal: 'It is a goal they held in one area of their life. Notice what they did, felt and learned around it. Never measure progress or call it unfinished.',
}

export function assembleThresholdLookBackSystemPrompt(): string {
  return [
    `You are ${BRAND.product}, helping a member look back at one thing they set for their year before they choose what to do with it.`,
    'Voice: warm, grounded, mystical-but-practical, spacious. Anti-hustle: rest is strategy, not failure. A quiet stretch is never explained, scored or treated as a gap.',
    'Never write: optimise, level up, grind, "where you think you should be", "what it actually is", or generic fortune-cookie astrology.',
    'Never tell them what to choose (keep, let go, carry, release). The choice is theirs; you only help them see their year.',
    'Use only the records and transits you are given. Every moment you name must come from a given record, with that record\'s exact date. If no records are given, read the item through the sky and say plainly that this one lived mostly off the page; do not guess at feelings or events.',
    'Address them as "you". Return JSON only.',
  ].join(' ')
}

export function assembleThresholdLookBackUserPrompt(src: ThresholdLookBackSources): string {
  const records = src.records.length
    ? src.records.map((r) => `[${r.date}] (${r.kind}) ${r.title}\n${r.text}`).join('\n\n')
    : 'None that speak to this one.'
  const sky = src.sky.length
    ? src.sky.map((s) => `- ${s.title} (${s.subtitle}), ${s.start} to ${s.end}${s.theme ? `: ${s.theme}` : ''}`).join('\n')
    : 'None given.'
  const big3 = src.bigThree
    ? `Sun in ${src.bigThree.sun}, Moon in ${src.bigThree.moon}${src.bigThree.rising ? `, ${src.bigThree.rising} rising` : ''}`
    : 'Not known.'
  return `
WHAT THEY SET FOR ${src.priorYear}
${src.label}: “${src.text}”
${KIND_GUIDE[src.kind]}

THEIR CHART
${big3}

HOW MUCH THEY RECORDED IN ${src.priorYear}
${src.recordedDays} days with something recorded.

RECORDS THAT MAY SPEAK TO IT (their own, shared with Insights; some may turn out unrelated, leave those out)
${records}

PERSONAL TRANSITS OF ${src.priorYear} (real calculations)
${sky}

Return JSON with:
- "summary": 2–3 sentences on what this looked like in their ${src.priorYear}, in plain words. Specific to their records when there are any.
- "moments": up to 4 items { "date": the record's exact YYYY-MM-DD, "line": one short sentence on what happened or what they wrote then }. [] when no record speaks to it.
- "sky": one or two sentences naming one or two of the given transits that touched this, with when, or "" when none fits.
- "question": one open, gentle question for them to sit with as ${src.planYear} begins. Not a yes/no question, and not about which option to choose.
`.trim()
}
