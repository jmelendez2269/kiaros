/** The onboarding journey: steps, chart readings, the first step and the saved draft. Pure and safe in the browser. */
import { z } from 'zod'
import { allAreaDefinitions } from '@/lib/areas'
import { isJourneyData, oneOf, text, type JourneyData } from '@/lib/journey/progress'
import type { JourneyForecast, JourneyYear } from '@/lib/journey/year'
import { personalStarters } from '@/lib/studies/insight'
import { label as skyLabel } from '@/lib/studies/model'
import { TRADITION_HOUSE_DEFAULTS, type HouseSystem, type NatalChart, type Tradition, type ZodiacSign } from '@/types/blueprint'
import type { FirstPlanData } from './first-plan'

export const ONBOARDING_STEPS = ['arrive', 'chart', 'sky', 'matters', 'voices', 'question', 'begin'] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]
export const ONBOARDING_LABEL: Record<OnboardingStep, string> = {
  arrive: 'Arrival', chart: 'My chart', sky: 'My year ahead', matters: 'What matters now',
  voices: 'Voices I follow', question: 'A question to follow', begin: 'Begin',
}

export function onboardingSteps(o: { limited: boolean; sky: boolean; voices: boolean; question?: boolean }): OnboardingStep[] {
  if (o.limited) return o.sky ? ['arrive', 'chart', 'sky'] : ['arrive', 'chart']
  return ONBOARDING_STEPS.filter((s) => (s !== 'sky' || o.sky) && (s !== 'voices' || o.voices) && (s !== 'question' || o.question !== false))
}

// ── More choices ────────────────────────────────────────────────────────────
export const TRADITIONS: Array<{ id: Tradition; label: string; about: string }> = [
  { id: 'evolutionary', label: 'Evolutionary', about: 'Soul growth and lifelong themes. A good starting place.' },
  { id: 'karmic', label: 'Karmic', about: 'Karma, dharma and inherited patterns.' },
  { id: 'psychological', label: 'Psychological', about: 'Archetypes, shadow work and your inner landscape.' },
  { id: 'traditional', label: 'Traditional / Hellenistic', about: 'Ancient timing methods, sect and time lords.' },
  { id: 'synthesis', label: 'Synthesis', about: 'Weaves all four lenses together.' },
]
export const HOUSES: Array<{ id: HouseSystem; label: string; about: string }> = [
  { id: 'porphyry', label: 'Porphyry', about: 'Each quarter of the chart is split into three.' },
  { id: 'whole_sign', label: 'Whole Sign', about: 'Each house is one whole sign.' },
  { id: 'placidus', label: 'Placidus', about: 'The most common modern method.' },
]
export interface MoreChoices { tradition: Tradition; houseSystem: HouseSystem; marketing: boolean; fieldNotes: boolean }
export const DEFAULT_CHOICES: MoreChoices = { tradition: 'evolutionary', houseSystem: TRADITION_HOUSE_DEFAULTS.evolutionary, marketing: false, fieldNotes: false }

// ── Chart readings ──────────────────────────────────────────────────────────
export const POINTS = ['sun', 'moon', 'rising', 'mercury', 'venus', 'mars'] as const
export type ChartPoint = (typeof POINTS)[number]
export type Feedback = Partial<Record<ChartPoint, 'yes' | 'no'>>

export const POINT_INFO: Record<ChartPoint, { name: string; glyph: string; heading: string; about: string }> = {
  sun: { name: 'Sun', glyph: '☉', heading: 'What grounds you', about: 'Astrologers read the Sun as a symbol of identity. When do you feel most like yourself?' },
  moon: { name: 'Moon', glyph: '☽', heading: 'How you process feelings', about: 'The Moon represents emotional needs. Think of the last time you felt unsettled. What helped?' },
  rising: { name: 'Rising', glyph: '↑', heading: 'How you meet the world', about: 'Your rising sign was on the eastern horizon when you were born. How do you approach an unfamiliar room?' },
  mercury: { name: 'Mercury', glyph: '☿', heading: 'How you think and talk', about: 'Mercury is read as the way you learn, speak and make sense of things.' },
  venus: { name: 'Venus', glyph: '♀', heading: 'What you love and value', about: 'Venus is read as what draws you in, in people, beauty and pleasure.' },
  mars: { name: 'Mars', glyph: '♂', heading: 'How you go after things', about: 'Mars is read as your drive: how you start, push and handle friction.' },
}

/** How each placement tends to express its sign's theme. */
export const POINT_LEAD: Record<ChartPoint, string> = {
  sun: 'you come alive through', moon: 'you find comfort in', rising: 'you meet new things by',
  mercury: 'your thinking leans toward', venus: 'you feel drawn to', mars: 'your energy moves through',
}

export const SIGN_THEME: Record<ZodiacSign, [string, string]> = {
  Aries: ['starting small', 'Try one bold first step before deciding what comes next.'],
  Taurus: ['finding a steady rhythm', 'Choose a small ritual you can repeat, like making tea before opening a notebook.'],
  Gemini: ['thinking out loud', 'Try talking an idea through or writing a few lines to hear yourself think.'],
  Cancer: ['feeling at home', 'Bring a familiar comfort with you, like a favorite mug or a photo.'],
  Leo: ['showing your work', 'Share something unfinished with someone who cheers you on.'],
  Virgo: ['tending to details', 'Choose one small thing you can make a little easier today.'],
  Libra: ['finding balance', 'Notice where you’ve made room for others. What would make room for you too?'],
  Scorpio: ['exploring beneath the surface', 'Write down the thought you keep coming back to. What makes it matter?'],
  Sagittarius: ['following your curiosity', 'Follow a question that interests you for ten minutes, wherever it takes you.'],
  Capricorn: ['building in stages', 'Think of a goal you care about. What would the first milestone look like?'],
  Aquarius: ['trying a new approach', 'Change one familiar routine and notice what becomes possible.'],
  Pisces: ['making space for imagination', 'Take a quiet minute and picture how you’d like the day to feel.'],
}

export const signOfPoint = (chart: NatalChart, p: ChartPoint): ZodiacSign => (p === 'rising' ? chart.rising : chart[p].sign)
export const pointsOf = (chart: NatalChart): ChartPoint[] => POINTS.filter((p) => p !== 'rising' || (!chart.birthTimeUnknown && !!chart.rising))

/** Drops answers about placements this chart can't support. */
export function cleanFeedback(chart: NatalChart, feedback: Feedback, moonUncertain: boolean): Feedback {
  const out: Feedback = {}
  for (const p of pointsOf(chart)) if (feedback[p] && !(p === 'moon' && moonUncertain)) out[p] = feedback[p]
  return out
}

/** Only readings the member said feel true carry forward. */
export function endorsed(chart: NatalChart, feedback: Feedback): string | undefined {
  const lines = pointsOf(chart).filter((p) => feedback[p] === 'yes').map((p) => {
    const sign = signOfPoint(chart, p)
    return `${sign} ${POINT_INFO[p].name} · ${SIGN_THEME[sign][0]}`
  })
  return lines.length ? lines.join('; ').slice(0, 600) : undefined
}

// ── What the server prepares ────────────────────────────────────────────────
export type WeekTone = 'begin' | 'build' | 'gather' | 'release' | 'review'
export interface WeekSky {
  /** "Full Moon in Cancer on Jan 22" */
  title: string
  detail: string
  meaning: string
  tone: WeekTone
}
export interface OnboardingContext {
  today: string
  year: number
  sky: JourneyYear | null
  week: WeekSky
  forecasts: JourneyForecast[] | null
  /** Whether a Self-discovery question can be started. */
  studies: boolean
  word: { word: string; rationale: string } | null
}

// ── Areas and goals ─────────────────────────────────────────────────────────
export interface AreaChoice { slug: string; goal: string }
export const MAX_AREAS = 4
export const MAX_GOAL = 200
export const areaName = (slug: string) => allAreaDefinitions().find((a) => a.slug === slug)?.name ?? slug

/** A word that places each area in one of Self-discovery's themes. */
const AREA_THEME: Record<string, string> = {
  relationships: 'relationships', financial: 'budget', 'work-career': 'work', 'health-wellness': 'energy',
  'creative-projects': 'creative', 'personal-growth': 'boundaries', family: 'family', spirituality: 'grounded',
}

export interface QuestionIdea { question: string; type: string; key: string; sky: string; reason: string }

export function questionIdeas(chart: NatalChart, areas: AreaChoice[]): QuestionIdea[] {
  const goals = areas.map((a) => ({ title: a.goal.trim() || areaName(a.slug), area: AREA_THEME[a.slug] }))
  return personalStarters(chart, goals).slice(0, 3).map((s) => ({
    question: s.question, type: s.condition_type, key: s.condition_key, sky: skyLabel(s), reason: s.reason,
  }))
}

// ── First step ──────────────────────────────────────────────────────────────
const STEPS: Record<WeekTone, (what: string) => [string, string, string]> = {
  begin: (w) => [`Write one sentence about what you want for ${w}.`, `Spend ten minutes on the very first piece of ${w}.`, `Choose a day this week to begin with ${w}.`],
  build: (w) => [`Give ${w} fifteen unhurried minutes.`, `Clear one small obstacle in the way of ${w}.`, `Tell one supportive person about ${w}.`],
  gather: (w) => [`Notice what is already working in ${w} and write it down.`, `Share where you are with ${w} with someone you trust.`, `Mark one small thing you've done for ${w}.`],
  release: (w) => [`Set down one thing that makes ${w} harder.`, `Write down what you no longer need to carry around ${w}.`, `Leave an open half hour near ${w} and rest.`],
  review: (w) => [`Look back at an earlier attempt around ${w}. What would you keep?`, `Reread your notes or messages about ${w}.`, `Tidy one loose end connected to ${w}.`],
}
const PROMPT: Record<WeekTone, string> = {
  begin: 'What felt possible when I began?', build: 'What helped me keep going?', gather: 'What came into view?',
  release: 'What was I ready to put down?', review: 'What did looking again show me?',
}
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

export function firstStep(o: { week: WeekSky; areas: AreaChoice[]; vision: string; sky: JourneyYear | null; insight?: string; variant?: number }): FirstPlanData {
  const lead = o.areas.find((a) => a.goal.trim()) ?? o.areas[0]
  const goal = lead?.goal.trim().replace(/[.!?]+$/, '') ?? ''
  const what = goal ? `“${clip(goal, 90)}”` : lead ? areaName(lead.slug).toLowerCase() : 'what matters to you now'
  const options = STEPS[o.week.tone](what)
  const variant = Math.abs(Math.trunc(o.variant ?? 0)) % options.length
  const timing = lead ? o.sky?.areas.find((a) => a.slug === lead.slug) : undefined
  const focus = o.sky?.focus[0]
  const direction = o.vision.trim() || goal || (lead ? `Making room for ${areaName(lead.slug).toLowerCase()}` : 'Getting to know my year')
  return {
    focus: { key: 'custom', detail: clip(goal || direction, 300) },
    year: clip(direction, 300),
    season: clip(timing?.lead || focus?.lead || 'Follow what has your attention.', 400),
    month: clip(timing ? `${timing.name} this year: ${timing.timing}.` : focus?.reasons[0] ? `${focus.label} this year: ${focus.reasons[0]}.` : 'Notice what keeps returning.', 400),
    week: clip(`${o.week.title}. ${o.week.meaning}`, 500),
    action: options[variant],
    why: clip([`${o.week.title}.`, lead ? `You chose ${goal ? `“${clip(goal, 120)}”` : areaName(lead.slug)}.` : '', o.insight ? `You connected with ${o.insight}.` : ''].filter(Boolean).join(' '), 600),
    prompt: PROMPT[o.week.tone],
    variant,
  }
}

// ── What completion accepts ─────────────────────────────────────────────────
const slugs = allAreaDefinitions().map((a) => a.slug) as [string, ...string[]]
export const journeyChoices = z.object({
  areas: z.array(z.object({ slug: z.enum(slugs), goal: z.string().trim().max(MAX_GOAL) })).max(MAX_AREAS),
  vision: z.string().trim().max(2000),
  word: z.string().trim().max(80),
})
export type JourneyChoices = z.infer<typeof journeyChoices>

// ── Draft ───────────────────────────────────────────────────────────────────
export interface OnboardingDraft {
  step: OnboardingStep
  feedback: Feedback
  areas: AreaChoice[]
  vision: string
  word: string
  question: QuestionIdea | null
  approximate: boolean
}

export function readOnboardingDraft(data: JourneyData): OnboardingDraft {
  const feedback: Feedback = {}
  if (isJourneyData(data.feedback))
    for (const p of POINTS) {
      const v = oneOf(data.feedback[p], ['yes', 'no'] as const)
      if (v) feedback[p] = v
    }
  const areas = (Array.isArray(data.areas) ? data.areas : [])
    .filter(isJourneyData)
    .filter((a) => typeof a.slug === 'string' && slugs.includes(a.slug))
    .slice(0, MAX_AREAS)
    .map((a) => ({ slug: String(a.slug), goal: text(a.goal, MAX_GOAL) }))
  const q = isJourneyData(data.question) ? data.question : null
  const question = q && text(q.question) && text(q.type) && text(q.key)
    ? { question: text(q.question, 180), type: text(q.type, 40), key: text(q.key, 60), sky: text(q.sky, 80), reason: text(q.reason, 300) }
    : null
  return {
    step: oneOf(data.step, ONBOARDING_STEPS) ?? 'arrive', feedback, areas,
    vision: text(data.vision), word: text(data.word, 80), question, approximate: data.approximate === true,
  }
}
