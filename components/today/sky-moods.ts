import { K } from '@/components/almanac'

/**
 * The Today sky banner's light by time of day, read from the user's own
 * clock. Only the light changes: the sky, how many stars show and the Moon's
 * glow. Words and readouts stay where they are.
 */
export type SkyMoodId = 'dawn' | 'day' | 'dusk' | 'night' | 'late'

export interface SkyMood {
  id: SkyMoodId
  /** The sky, as a CSS background. */
  background: string
  /** 0–1: how much of the starfield shows. */
  stars: number
  /** 0–1: the Moon disc's opacity. Daylight washes it out. */
  moon: number
  /** 0–1: the halo behind the Moon. */
  halo: number
  /** The Moon's dark side: near the sky's own colour, so it reads as unlit. */
  moonDark: string
  /** A filter on the Moon disc (daylight greys it a little). */
  moonFilter: string
}

/** Night is the banner as it was first built, and the server-rendered look. */
export const SKY_MOODS: Record<SkyMoodId, SkyMood> = {
  dawn: {
    id: 'dawn',
    background: [
      'radial-gradient(ellipse 70% 70% at 12% 120%, rgba(240,170,90,0.62), transparent 62%)',
      'linear-gradient(180deg, #0d1026 0%, #252957 44%, #5f4470 76%, #b07a68 100%)',
    ].join(', '),
    stars: 0.3,
    moon: 0.85,
    halo: 0.35,
    moonDark: '#33355a',
    moonFilter: 'none',
  },
  day: {
    id: 'day',
    background: [
      'radial-gradient(circle 300px at 88% 26%, rgba(255,255,255,0.14), transparent 70%)',
      'linear-gradient(180deg, #132c5c 0%, #1d4580 55%, #3566a6 100%)',
    ].join(', '),
    stars: 0,
    moon: 0.6,
    halo: 0,
    moonDark: '#3d5c94',
    moonFilter: 'saturate(0.6)',
  },
  dusk: {
    id: 'dusk',
    background: [
      'radial-gradient(ellipse 70% 60% at 18% 120%, rgba(226,120,110,0.5), transparent 62%)',
      'linear-gradient(180deg, #0b0d1f 0%, #28215a 46%, #573873 78%, #93597a 100%)',
    ].join(', '),
    stars: 0.65,
    moon: 1,
    halo: 0.7,
    moonDark: '#24264a',
    moonFilter: 'none',
  },
  night: {
    id: 'night',
    background: [
      `radial-gradient(circle 280px at 86% 30%, ${K.stelloBlueSoft}24, transparent 70%)`,
      `radial-gradient(ellipse 55% 60% at 8% 118%, ${K.ember}38, transparent 62%)`,
      `linear-gradient(180deg, ${K.midnight} 0%, ${K.bg2} 45%, ${K.stelloBlueDeep}aa 100%)`,
    ].join(', '),
    stars: 1,
    moon: 1,
    halo: 1,
    moonDark: '#1b1d36',
    moonFilter: 'none',
  },
  late: {
    id: 'late',
    background: [
      `radial-gradient(circle 300px at 86% 30%, ${K.stelloBlueSoft}2e, transparent 70%)`,
      'linear-gradient(180deg, #05060c 0%, #0a0c18 60%, #0f1736 100%)',
    ].join(', '),
    stars: 1,
    moon: 1,
    halo: 1,
    moonDark: '#15172c',
    moonFilter: 'brightness(1.08)',
  },
}

export const SKY_MOOD_ORDER: SkyMoodId[] = ['dawn', 'day', 'dusk', 'night', 'late']

/** Which mood a local clock hour (0–23) falls in. */
export function skyMoodForHour(hour: number): SkyMoodId {
  if (hour >= 5 && hour < 8) return 'dawn'
  if (hour >= 8 && hour < 17) return 'day'
  if (hour >= 17 && hour < 20) return 'dusk'
  if (hour >= 20) return 'night'
  return 'late'
}
