/** The welcome guide, a guide for each page, first steps and the order notices wait in. Pure. */
import { BRAND } from '@/lib/brand'
import type { Notices } from '@/lib/journey/progress'

export type GuideTone = 'today' | 'insights' | 'journal' | 'stelloquy' | 'year' | 'blueprint' | 'self'

export interface GuideAccess { planner: boolean; oracle: boolean; forecasts: boolean }

export interface GuidePlace {
  name: string
  glyph: string
  /** 'stelloquy' opens the conversation drawer. */
  href: string
  tone: GuideTone
  body: string
}
export interface GuidePart { id: string; title: string; lead: string; tone: GuideTone; places: GuidePlace[] }

export function welcomeGuide(a: GuideAccess): GuidePart[] {
  const parts: GuidePart[] = [
    { id: 'plan', title: 'Plan', lead: 'See the shape of your year.', tone: 'blueprint', places: [
      { name: 'Blueprint', glyph: '◐', href: '/blueprint', tone: 'blueprint', body: 'Your year, written week by week from your chart, your goals and the real sky.' },
      { name: 'Calendar', glyph: '▦', href: '/year', tone: 'year', body: 'Your week, month and year laid out beside the sky.' },
      ...(a.forecasts ? [{ name: 'Forecasts', glyph: '✧', href: '/forecasts', tone: 'year' as const, body: 'Bring in videos from astrologers you follow and see their topics across your year, always credited to them.' }] : []),
    ] },
    { id: 'live', title: 'Live', lead: 'Meet one day at a time.', tone: 'today', places: [
      { name: 'Today', glyph: '☉', href: '/today', tone: 'today', body: 'The sky right now, an intention from your Blueprint and a small, optional check-in.' },
      { name: 'Journal', glyph: '✎', href: '/journal', tone: 'journal', body: 'Each entry keeps the sky it was written under. You choose which entries Kairos may draw on.' },
    ] },
    { id: 'notice', title: 'Notice', lead: 'Look back and see what returns.', tone: 'insights', places: [
      { name: 'Insights', glyph: '◎', href: '/insights', tone: 'insights', body: 'Memories, patterns and look backs for every week, month and quarter.' },
      { name: 'Self-discovery', glyph: '◇', href: '/insights/research', tone: 'insights', body: 'Follow one question about yourself and compare your days under different skies.' },
      { name: 'Connections', glyph: '☍', href: '/insights/connections', tone: 'insights', body: 'Record moments and link the entries, conversations and topics that belong together.' },
    ] },
    { id: 'ask', title: 'Ask', lead: 'Talk it through.', tone: 'stelloquy', places: [
      { name: BRAND.oracle, glyph: '✦', href: 'stelloquy', tone: 'stelloquy', body: a.oracle
        ? `A conversation that knows your chart, your Blueprint and the sky. Ask about today or about a season ahead, and see what ${BRAND.oracle} drew on under each answer.`
        : `A conversation that knows your chart, your Blueprint and the sky. ${BRAND.oracle} comes with plans that include it.` },
    ] },
  ]
  return parts
}

// ── Page guides ─────────────────────────────────────────────────────────────
export interface PageGuide { name: string; tone: GuideTone; points: Array<[string, string]> }

const g = (name: string, tone: GuideTone, ...points: Array<[string, string]>): PageGuide => ({ name, tone, points })

const patterns = g('Patterns', 'insights',
  ['What a pattern is', 'A sky you have written under more than once, such as a Moon phase or a transit. It describes what you recorded and can’t show a cause.'],
  ['Search your experiences', 'Try a question like “When did I set boundaries?”, or choose a theme to narrow the list.'],
  ['Follow one further', 'Open a pattern to read the memories behind it, see when that sky returns, or investigate it with a Self-discovery question.'])
const reflections = g('Reflections', 'insights',
  ['A reflection for each period', 'Weeks, months, quarters and years each have one. A period with nothing recorded is read from the sky you moved through.'],
  ['You have the last word', 'Under an observation you can say whether it rings true. A correction is kept and shapes later reflections.'])
const forecasts = g('Forecasts', 'year',
  ['Add a forecast', 'Paste a YouTube link and check the astrologer’s name. Add the transcript now or later. Kairos never downloads one itself.'],
  ['Topics across your year', 'The timeline places each topic by date. Add a second astrologer to see where they agree and differ.'],
  ['Open a topic', 'Record what happened, connect a memory or start a Self-discovery question. What you write about what happened stays private.'],
  ['Library and comparison', 'The Library holds everything you saved, and Forecast Intelligence compares sources with your chart and experiences.'])

/** Longest matching path wins. */
const PAGES: Array<[string, PageGuide]> = [
  ['/today', g('Today', 'today',
    ['The sky and your day', 'The banner shows the sky now. Below it are an intention from your Blueprint and a place for one line about today.'],
    ['An optional check-in', 'Note your energy and mood if you like. It is never scored, and your look backs can read it.'],
    ['When a sky returns', 'If you have written under today’s sky before, Today can bring that earlier entry back.'],
    ['Questions and forecasts', 'Self-discovery questions you follow and this week’s forecast topics appear here too.'])],
  ['/planner', g('Day planner', 'today', ['Plan the day', 'Give the things you want to do a place in your day, beside the sky.'])],
  ['/insights', g('Insights', 'insights',
    ['Your sky of memories', 'Choose a constellation to see dated journal entries and open the originals.'],
    ['Discoveries', 'Cards bring back memories under similar skies and compare your check-ins. Open one to write about it, pin it or set it aside.'],
    ['Go further', 'Patterns, Self-discovery, Connections and Reviews each open from the Insights menu.'])],
  ['/insights/map', patterns],
  ['/journal/patterns', patterns],
  ['/insights/research', g('Self-discovery', 'insights',
    ['Choose a question', 'For you suggests questions from your goals and chart. Open one to read more, or write your own. Start noticing begins today.'],
    ['Answer now and then', 'In Following, answer on matching days and on ordinary ones. Leave forgotten days blank.'],
    ['Discoveries', 'After enough answers, Kairos compares the two groups. A difference is something to wonder about and can’t show a cause.'],
    ['Private by default', `${BRAND.oracle} and look backs see a question only if you share it. Advanced holds the fuller tools.`])],
  ['/insights/connections', g('Connections', 'insights',
    ['Record a moment', 'Save a dated observation, question, milestone or chapter.'],
    ['Link what belongs together', 'Select an item to explore it. Discover suggests matches, and nothing is linked until you choose Connect.'],
    ['Find and tend', 'My memories searches by date or title. Manage links lets you unlink records and keep both originals.'])],
  ['/insights/mind-map', g('Mind map', 'insights',
    ['Each star is a theme', `Larger stars have more saved moments from your ${BRAND.oracle} conversations. Lines join themes saved together.`],
    ['Move around', 'Drag, pinch or use the zoom controls. Select a star to grow a branch, or switch to List view.'],
    ['Change the view', 'Try Emotions, Astrology, Timeline or Hidden links to see the same conversations another way.'])],
  ['/reviews', g('Reviews', 'insights',
    ['Three views', 'Year shows everything at a glance, Month by month opens one quarter at a time, and Sky cycles lists retrogrades, eclipses and slow transits.'],
    ['Every period has a look back', 'A week or month with nothing recorded is still read, from the sky and your chart.'],
    ['What else each month holds', 'Forecast topics from that time and your progress on Self-discovery questions.'])],
  ['/reflections', reflections],
  ['/journal/look-back', reflections],
  ['/journal/letters', g('Sealed letters', 'journal',
    ['Choose a sky', 'Each date is calculated from where the Sun, Moon and planets stand today.'],
    ['When the day comes', 'Today lets you know a letter is ready. You can also add the date to your own calendar.'],
    ['Kept private', `Letters never reach Insights or ${BRAND.oracle}.`])],
  ['/journal', g('Journal', 'journal',
    ['Written under a sky', 'Every entry keeps a snapshot of the sky it was written under.'],
    ['You decide what is shared', `Choose whether an entry can appear in Insights and whether ${BRAND.oracle} can recall it. You can change this later.`],
    ['A line is enough', 'There is no right length, and days you leave unwritten are never counted against you.'])],
  ['/oracle', g(BRAND.oracle, 'stelloquy',
    ['Ask about any time', 'Mention a month or season and the answer draws on the sky and Blueprint for those dates.'],
    ['See the sources', `Open What ${BRAND.oracle} had to draw on under an answer.`],
    ['Only what you share', `Journal entries and Self-discovery questions are used only when you include them.`])],
  ['/year', g('Calendar', 'year',
    ['Week, month and year', 'Move between views to see your plans beside the sky.'],
    ['Forecasts alongside', 'Topics from forecasts you follow appear on the dates they cover.'])],
  ['/calendar', g('Calendar', 'year', ['Your plans beside the sky', 'See what is planned and what the sky holds on each day.'])],
  ['/forecasts', forecasts],
  ['/year/forecasts', forecasts],
  ['/look-ahead', g('Look ahead', 'year', ['Next year’s sky', 'Choose a moment on the ring to see which part of life it touches, then review your goals for the year.'])],
  ['/blueprint', g('Blueprint', 'blueprint',
    ['Your year, week by week', 'Written from your chart, your goals and the real sky. Use the arrows to move between weeks.'],
    ['The astrology behind it', 'Open Astrology behind this week for the original theme and context.'],
    ['The year by house', 'See where slow planets and eclipses move through your chart. This part is calculated from the sky.'])],
  ['/self', g('Self', 'self',
    ['Your natal chart', 'Explore your placements, houses and aspects.'],
    ['Human Design', 'Find your type, strategy and authority further down the page.'])],
  ['/human-design', g('Human Design', 'self', ['Your design', 'Explore your type, strategy, authority and profile.'])],
  ['/areas', g('Life areas', 'self',
    ['Goals in your own words', 'Each area holds the goals you set for that part of life.'],
    ['Timing in your chart', 'Open an area to see the houses it lives in and when the sky moves through them this year.'])],
  ['/curriculum', g('Curriculum', 'self', ['Study at your own pace', 'Set up a course and follow its sessions week by week. Sessions also appear on Today.'])],
]

export function pageGuide(pathname: string): PageGuide | null {
  if (pathname.startsWith('/year/unwrapped')) return null
  let best: [string, PageGuide] | null = null
  for (const entry of PAGES)
    if ((pathname === entry[0] || pathname.startsWith(entry[0] + '/')) && (!best || entry[0].length > best[0].length)) best = entry
  return best?.[1] ?? null
}

// ── First steps ─────────────────────────────────────────────────────────────
export interface FirstStep { id: string; title: string; body: string; cta: string; href: string; tone: GuideTone }
export const firstStepNotice = (id: string) => `keep:step:${id}`
export const FIRST_STEPS_OFF = 'keep:steps-off'
export const GUIDE_OFFERED = 'keep:guide-offered'

export function firstSteps(a: GuideAccess, done: { journal?: boolean; forecast?: boolean; study?: boolean } = {}): FirstStep[] {
  if (!a.planner) return []
  const all: Array<FirstStep | false> = [
    !done.journal && { id: 'journal', title: 'A first journal line', body: 'One sentence about today is plenty. It will keep the sky you wrote it under.', cta: 'Open Journal', href: '/journal', tone: 'journal' },
    a.oracle && { id: 'ask', title: `A first question for ${BRAND.oracle}`, body: 'Try asking what is worth paying attention to this week.', cta: `Open ${BRAND.oracle}`, href: 'stelloquy', tone: 'stelloquy' },
    { id: 'chart', title: 'Spend a moment with your chart', body: 'Your placements, houses and Human Design are waiting in Self.', cta: 'Open Self', href: '/self', tone: 'self' },
    !done.study && { id: 'study', title: 'A question to wonder about', body: 'Self-discovery suggests a few small questions drawn from your chart and goals.', cta: 'Open Self-discovery', href: '/insights/research', tone: 'insights' },
    a.forecasts && !done.forecast && { id: 'forecast', title: 'Bring along an astrologer', body: 'If you follow someone’s forecasts, you can place their topics across your year.', cta: 'Open Forecasts', href: '/forecasts', tone: 'year' },
  ]
  return all.filter((s): s is FirstStep => !!s)
}

/** Members in their first month are offered the guide and first steps. */
export function isNewMember(joined: string | null, now: number): boolean {
  const at = joined ? Date.parse(joined) : NaN
  return Number.isFinite(at) && now - at < 30 * 86_400_000
}

export const openSteps = (steps: FirstStep[], notices: Notices) => steps.filter((s) => !notices[firstStepNotice(s.id)])

/** One first step a day at most, so they never queue up. */
export function stepsResting(notices: Notices, now: number): boolean {
  return !!notices[FIRST_STEPS_OFF] || Object.entries(notices).some(([id, at]) => (id.startsWith('keep:step:') || id === GUIDE_OFFERED) && now - Date.parse(at) < 20 * 3_600_000)
}
export function stepToOffer(steps: FirstStep[], notices: Notices, now: number): FirstStep | null {
  return stepsResting(notices, now) ? null : openSteps(steps, notices)[0] ?? null
}

// ── Notices ─────────────────────────────────────────────────────────────────
/** Lower comes first. Only one invitation shows at a time. */
export const NOTICE_ORDER = { guide: 0, crossing: 10, sky: 20, review: 30, ahead: 40, reflection: 50, discovery: 55, step: 60 } as const

export function nextNotice<T extends { id: string; order: number }>(list: T[]): T | null {
  return [...list].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))[0] ?? null
}

export const snoozed = (notices: Notices, id: string, now: number) => !!notices[id] && Date.parse(notices[id]) > now
export const snoozeUntil = (now: number, days: number) => new Date(now + days * 86_400_000).toISOString()
