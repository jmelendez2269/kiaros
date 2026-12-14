/**
 * Plain-language explanations for the Human Design and Gene Keys screens.
 *
 * These sit in "In plain words" folds under the chart's own wording, which
 * stays as written. Write them the way you'd explain the idea to a friend:
 * short, everyday words, no jargon left unexplained, and never a verdict.
 * The chart is one input among many.
 */

import type { HumanDesignAuthority, HumanDesignType } from '@/lib/ephemeris/human-design/bodygraph'
import type { SphereName } from '@/lib/ephemeris/human-design/gene-keys'

export const TYPE_PLAIN: Record<HumanDesignType, string> = {
  Generator:
    "Your energy is built to be spent on what genuinely lights you up. You're at your best answering what life brings you, like a question, an invitation or something right in front of you, rather than pushing things into being from scratch. When something is right for you, you feel a clear gut yes and steady energy for it.",
  'Manifesting Generator':
    "You have a Generator's steady energy plus a quick, multi-track way of moving. You often skip steps, run several interests at once, and change course fast. That's how you're built, not a lack of focus. Letting people know before you change direction saves a lot of friction.",
  Manifestor:
    "You're here to start things. Your energy comes in strong bursts rather than a steady stream, and you can move without waiting on anyone. Telling the people around you what you're about to do keeps the way clear, so they aren't caught off guard.",
  Projector:
    "You're here to see people and systems clearly and guide them. Your energy isn't built for long, steady output, so rest is part of your design, not a failing. Your guidance lands best when someone has recognised you and asked for it.",
  Reflector:
    "You're rare, about 1 in 100 people. You take in the people and places around you and reflect them back, so your surroundings matter a great deal. Big decisions want time, about a month, so you can feel how they sit across the Moon's whole cycle.",
}

/** For places that only have the type and authority as plain strings. */
export function typePlain(type: string): string | null {
  return (TYPE_PLAIN as Record<string, string>)[type] ?? null
}

export function authorityPlain(authority: string): string | null {
  return (AUTHORITY_PLAIN as Record<string, string>)[authority] ?? null
}

export const STRATEGY_PLAIN =
  "Strategy is the simple everyday habit that lets your type's energy flow with less resistance. It's a way of entering things, not a rule."

export const AUTHORITY_PLAIN: Record<HumanDesignAuthority, string> = {
  Emotional:
    "Your clearest decisions come after your feelings have settled, not in the heat of the moment. Sleep on things. Let the highs and lows pass, then notice what still feels true.",
  Sacral:
    "Your gut answers in the moment, often before your mind has a reason, as a body-level yes or no. A useful test is to have someone ask you yes-or-no questions and notice your first sound or pull.",
  Splenic:
    "Your instinct speaks once, quietly, in the moment. It's a small knowing about what's safe or right right now. It doesn't repeat itself, so it's worth catching the first time.",
  'Ego-Manifested':
    'Your decisions come from what you truly want and are willing to put your heart and willpower behind. Listen for what you hear yourself say you want.',
  'Ego-Projected':
    "Your decisions come from what you truly want. Saying it out loud to someone you trust helps you hear whether your heart is really in it.",
  'Self-Projected':
    "You find your answer by talking it through and listening to your own voice. Your sense of who you are and where you're heading shows up in what you say.",
  Mental:
    "There's no single inner signal for you. Talk decisions through with people you trust, in places that feel right, and listen to how it sounds. Your mind is wonderful for reflecting, less so for deciding alone.",
  Lunar:
    'Give big decisions about a month, one full cycle of the Moon. Talk them over along the way and notice what stays consistent.',
}

export const AUTHORITY_INTRO =
  'Authority is where your most reliable decisions come from, the part of you to trust when choosing.'

export const PROFILE_INTRO =
  'Your profile is two numbers from 1 to 6. The first is how you tend to see yourself. The second is how others tend to experience you, often without you noticing.'

export const PROFILE_LINE_PLAIN: Record<number, { name: string; plain: string }> = {
  1: { name: 'Investigator', plain: 'You feel secure once you understand something properly. Research and solid foundations steady you.' },
  2: { name: 'Hermit', plain: 'You have natural talents that come out in their own time. You need time alone, and others often call you out of it.' },
  3: { name: 'Martyr', plain: "You learn by trying things and finding out what doesn't work. Those bumps are discoveries, not failures." },
  4: { name: 'Opportunist', plain: 'Life opens up through your people. Friendships and close networks are where your chances come from.' },
  5: { name: 'Heretic', plain: 'Others tend to see you as someone with practical answers, and project their hopes onto you.' },
  6: { name: 'Role Model', plain: 'Your life tends to move in three stages: trying things until about 30, stepping back to watch until about 50, then living as an example.' },
}

/** "5/1" → the two lines' plain meanings, or [] if the profile can't be read. */
export function profileLinesPlain(profile: string): { line: number; name: string; plain: string }[] {
  return profile
    .split('/')
    .map((part) => Number.parseInt(part, 10))
    .filter((n) => PROFILE_LINE_PLAIN[n])
    .map((n) => ({ line: n, ...PROFILE_LINE_PLAIN[n] }))
}

export function signaturePlain(signature: string, notSelf: string): string[] {
  return [
    `Signature is the feeling that tells you you're living in step with your design. For you, that's ${signature.toLowerCase()}.`,
    `Not-self is the feeling that tells you you've drifted from it. For you, that's ${notSelf.toLowerCase()}. Think of it as a dashboard light, not a judgment: a cue to pause and come back to your strategy.`,
  ]
}

export const CENTERS_PLAIN = [
  'Your chart has nine centers. Each is one area of life energy, like thinking, speaking, willpower or emotions.',
  'A defined center (coloured in) is a steady, always-on part of you. You can rely on it.',
  "An undefined center (left open) works the other way. You take in and amplify the energy of the people around you there. That makes you perceptive in that area, but it isn't consistently yours, so it helps not to decide from it.",
]

export const CENTER_PLAIN: Record<string, string> = {
  head: "inspiration, and the questions you can't stop thinking about",
  ajna: 'how you think things through and make sense of them',
  throat: 'speaking, and turning ideas into action',
  g: 'your sense of self, direction and love',
  heart: 'willpower, promises and self-worth',
  spleen: "instinct, health and in-the-moment safety",
  sacral: 'life force: work energy, stamina and sexuality',
  solarPlexus: 'emotions and moods, which move in waves',
  root: 'pressure and drive, the push to get things done',
}

export const CHANNELS_PLAIN = [
  'A channel is a steady line of energy between two centers. When both ends are switched on, it becomes a reliable part of how you work, day after day.',
  'The two numbers are the gates that connect, out of 64 in the chart.',
]

export const GENE_KEYS_PLAIN = [
  'Gene Keys read four points from your Human Design chart, the Sun and the Earth at your birth and about three months before it, as four life themes.',
  "Each theme has three levels. The Shadow is how it shows up when you're stressed or afraid. The Gift is how it shows up when you're engaged and at ease. The Siddhi is its rarest, fullest form: an ideal to sense, not a target to hit.",
  'A number like 22.4 means Gene Key 22 of 64, line 4. The line, from 1 to 6, is the flavour or style in which you live that theme.',
]

export const SPHERE_PLAIN: Record<SphereName, string> = {
  lifesWork: 'what you are here to do and give; what your work tends to circle around',
  evolution: 'the lesson that keeps coming back; the challenge that grows you',
  radiance: 'what keeps you well and lit up; how you shine when you feel healthy',
  purpose: 'what grounds you; the deepest reason underneath the rest',
}

/** Gene Keys words whose everyday meaning would mislead. */
const WORD_GLOSS: Record<string, string> = {
  Discrimination: 'discrimination, in its older sense of telling things apart wisely',
}

function gloss(word: string): string {
  return WORD_GLOSS[word] ?? word.toLowerCase()
}

export function primeGiftPlain(g: { sphere: SphereName; shadow: string; gift: string; siddhi: string }): string {
  return `About ${SPHERE_PLAIN[g.sphere]}. Under stress this can look like ${gloss(g.shadow)}. At its best it becomes ${gloss(g.gift)}. Its rarest form is ${gloss(g.siddhi)}.`
}
