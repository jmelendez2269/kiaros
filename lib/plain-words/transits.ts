/**
 * Plain-language explanations for transits: what "Pluto square natal Moon",
 * an orb or "applying" mean in everyday words. Shown in "In plain words"
 * folds beside the astrological wording, which stays as written.
 */

import { PLANET_MEANING } from '@/lib/human-design'
import type { AspectType, Planet } from '@/types/blueprint'

/** What a planet in the sky today brings, as a moving influence. */
const TRANSIT_PLANET_ROLE: Record<Planet, string> = {
  Sun: 'the Sun, which brings attention and vitality',
  Moon: 'the Moon, which colours mood for a day or two',
  Mercury: 'Mercury, which stirs thinking, talk and plans',
  Venus: 'Venus, which brings warmth, pleasure and the question of what you value',
  Mars: 'Mars, which brings heat, drive and sometimes friction',
  Jupiter: 'Jupiter, which opens things up and invites growth',
  Saturn: 'Saturn, which tests structures and asks for maturity',
  Uranus: 'Uranus, which brings sudden change and a pull towards freedom',
  Neptune: 'Neptune, which softens edges and dissolves what was certain',
  Pluto: 'Pluto, which brings slow, deep transformation',
}

/** How the two points sit, in words anyone can picture. */
const ASPECT_EVERYDAY: Record<AspectType, string> = {
  conjunction: 'sitting right on top of',
  opposition: 'directly across the sky from',
  square: 'at a right angle, the angle of friction, to',
  trine: 'at an easy, flowing angle to',
  sextile: 'at a gentle, helpful angle to',
}

const ASPECT_FEEL: Record<AspectType, string> = {
  conjunction: 'The two blend and intensify each other.',
  opposition: 'It can feel like a pull between two sides that both want room.',
  square: 'It can feel like pressure or tension, the kind that tends to push a change along.',
  trine: 'It tends to feel easy, so easy it can pass without notice.',
  sextile: "It offers a small opening that helps most if you take it up.",
}

/** One transit in everyday words. */
export function transitPlain(t: { planet: Planet; aspect: AspectType; natalPlanet: Planet }): string {
  return `Right now ${TRANSIT_PLANET_ROLE[t.planet]}, is ${ASPECT_EVERYDAY[t.aspect]} the place your ${t.natalPlanet} held when you were born (your ${t.natalPlanet}: ${PLANET_MEANING[t.natalPlanet].short}). ${ASPECT_FEEL[t.aspect]}`
}

/** How to read a transit's name, for the top of a fold. */
export const TRANSIT_NAME_PLAIN =
  'A transit is a planet in today’s sky lining up with a point in your birth chart. "Pluto square natal Moon" reads: Pluto, where it is now, sits at a square angle to where the Moon was when you were born. "Natal" always means your birth chart.'

export const ASPECTS_PLAIN =
  'The angle is the aspect. Conjunction: together. Sextile: gently helpful. Square: friction that pushes change. Trine: easy flow. Opposition: a pull between two sides.'

export const ORB_PLAIN =
  'The degree number is the orb: how far from exact the angle is. The smaller it is, the stronger it feels. Applying means it is getting closer to exact; separating means it is easing off.'

export const RARITY_PLAIN =
  'Slow planets take decades or centuries to go round the zodiac, so their contacts with your chart are rare and last months or years. A Pluto contact comes once in a lifetime at most. Uranus makes most of its angles twice in a full life, once on the way out and once on the way back.'

export const TIME_LEFT_PLAIN =
  'Time left is how long until this planet moves out of range of your birth point. Slow planets back up and go forward again (retrograde) as they pass, so a single transit can come and go across several years.'
