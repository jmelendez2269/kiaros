/**
 * User-facing copy for Find a good time.
 * Keep this file free of em dashes, en dashes, ampersands, and the banned phrases
 * listed in the product copy rules.
 */

import { BRAND } from '@/lib/brand'

export const DATE_FINDER_PATH = '/planner/find-a-time'

export const BASIS_LABEL = {
  traditional: 'traditional source',
  modern: 'modern convention',
  kairos: `${BRAND.product}'s own convention`,
} as const

export type ReasonBasis = keyof typeof BASIS_LABEL

export const PAGE = {
  kicker: 'Planner',
  title: 'Find a good time',
  lede: `Pick an intention and a date range. ${BRAND.product} looks at the sky for that span and offers a few windows, with the reasons behind each one.`,
  frame: 'These are suggestions from traditional timing. They are not the only times that can work.',
  footer: 'These are the best windows this search can see. They are not the only ones. Any hour you begin is a real beginning.',
  search: 'Look for windows',
  searching: 'Looking at the sky',
  intentionLegend: 'What are you timing?',
  titleLabel: 'Or name the task',
  titlePlaceholder: 'Write a short title',
  rangeLegend: 'Date range',
  fromLabel: 'From',
  toLabel: 'To',
  classifyHint: 'A matching intention will be suggested from the title.',
  pickChip: 'Pick an intention to continue.',
  medicalTitle: 'Medical decisions stay with a clinician',
  medicalBody:
    'This title sounds like a medical decision. Kairos does not time diagnosis, treatment, or care. If you meant a health routine, pick that intention or rename the task.',
  healthCaveat:
    'This times a health routine. Medical decisions belong with a clinician, not with a sky window.',
  coercion:
    'Astrologers often keep love work aimed at your own heart. A window here is never framed as the strongest time to move another person.',
  noChart: 'Without a birth chart, the ranking still uses the sky. The natal tie-in is left out, and the cards say so.',
  equalHours:
    'Sunrise is not defined at this latitude on some days, so those hours are equal two-hour stretches from midnight.',
  tuningLegend: 'Personal tuning',
  tuningOn: 'Use my Self-discovery notes and past choices',
  tuningOff: 'Leave personal tuning off',
  tuningIdle:
    'Personal tuning is on. Nothing in your Self-discovery notes or past choices is settled enough to use yet.',
  choose: 'Choose this window',
  addPlanner: 'Also add it to the planner',
  chosen: 'Saved',
  upcoming: 'Upcoming choices',
  past: 'Past choices',
  howWent: 'How did it go?',
  wentWell: 'It went well',
  mixed: 'Mixed',
  hard: 'It was hard',
  skip: 'Skip',
  noteLabel: 'A short note, if you want one',
  saveOutcome: 'Save',
  emptyUpcoming: 'No upcoming choices yet.',
  emptyPast: 'No past choices yet.',
  backPlanner: 'Back to planner',
  reasonsFor: 'In favour',
  reasonsAgainst: 'Against',
  sourcePrefix: 'Source',
  noWindows: 'No waking windows fell in that range. Try a wider span.',
  loadError: 'Your saved choices could not load. Please refresh the page.',
  flagOff: 'Find a good time is unavailable right now.',
  signIn: 'Please sign in again.',
  planNeeded: 'Saving a window comes with an active plan.',
  badRange: 'Choose a date range of up to 45 days, with the end on or after the start.',
  badIntention: 'Pick an intention, or write a title that matches one.',
  missingTable: 'Saved choices are not available yet. The sky search can still run.',
} as const

export const SLOT_LABEL = {
  strongest: 'Strongest',
  soonest: 'Soonest good',
  also: 'Also good',
  workable: 'Soonest workable',
  tonight: 'Tonight',
} as const

export const TIER_LABEL = {
  Strong: 'Strong',
  Good: 'Good',
  Workable: 'Workable',
  Gentle: 'Gentle',
} as const

export const OUTCOME_LABEL = {
  well: PAGE.wentWell,
  mixed: PAGE.mixed,
  hard: PAGE.hard,
  skipped: 'Skipped',
} as const
