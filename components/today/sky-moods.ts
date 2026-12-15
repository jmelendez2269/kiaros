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

/**
 * A soft seasonal tint laid over whichever mood is showing. The season comes
 * from the Sun's real position, so it turns at the equinoxes and solstices
 * (Aries, Cancer, Libra, Capricorn ingress), the same day for everyone.
 * Northern seasons by default; south of the equator they are flipped
 * (Settings → the sky's seasons).
 */
export type SkySeason = 'spring' | 'summer' | 'autumn' | 'winter'

export interface SkySeasonTint {
  id: SkySeason
  /** The tint, as a CSS background over the sky. */
  background: string
  /** How strongly it shows in each mood: fullest in the coloured hours, faintest late at night. */
  strength: Record<SkyMoodId, number>
}

const TINT_STRENGTH: Record<SkyMoodId, number> = { dawn: 1, day: 0.85, dusk: 1, night: 0.6, late: 0.45 }

export const SKY_SEASON_TINTS: Record<SkySeason, SkySeasonTint> = {
  // Fresh: a green-teal breath along the horizon.
  spring: {
    id: 'spring',
    background: [
      'radial-gradient(ellipse 75% 70% at 22% 96%, rgba(125,214,170,0.30), transparent 68%)',
      'linear-gradient(180deg, rgba(110,190,180,0.05) 0%, rgba(110,190,180,0.14) 100%)',
    ].join(', '),
    strength: TINT_STRENGTH,
  },
  // Warm: gold low in the sky, a little warmth all through it.
  summer: {
    id: 'summer',
    background: [
      'radial-gradient(ellipse 80% 72% at 32% 100%, rgba(244,196,112,0.32), transparent 68%)',
      'linear-gradient(180deg, rgba(240,180,120,0.06) 0%, rgba(240,180,120,0.14) 100%)',
    ].join(', '),
    strength: TINT_STRENGTH,
  },
  // Copper: rust and ember along the horizon.
  autumn: {
    id: 'autumn',
    background: [
      'radial-gradient(ellipse 75% 70% at 24% 98%, rgba(214,118,66,0.34), transparent 68%)',
      'linear-gradient(180deg, rgba(180,100,70,0.05) 0%, rgba(180,100,70,0.14) 100%)',
    ].join(', '),
    strength: TINT_STRENGTH,
  },
  // Cold and clear: a silver-blue wash from the top down.
  winter: {
    id: 'winter',
    background: [
      'radial-gradient(ellipse 90% 80% at 45% -10%, rgba(193,220,239,0.24), transparent 68%)',
      'linear-gradient(180deg, rgba(150,190,235,0.12) 0%, rgba(150,190,235,0.04) 100%)',
    ].join(', '),
    strength: TINT_STRENGTH,
  },
}

export type SkyHemisphere = 'north' | 'south'

/**
 * The account's choice (user_profiles.sky_hemisphere): a hemisphere, or null
 * to follow the planner location.
 */
export type SkyHemisphereChoice = SkyHemisphere | null

/**
 * The device-only choice from before it moved to the account. Still read as a
 * fallback for members who chose on a device and haven't chosen since.
 */
export const SKY_HEMISPHERE_COOKIE = 'kiaros-sky-hemisphere'

/** 'north' or 'south' from a stored value; anything else is no choice. */
export function parseSkyHemisphereChoice(value: string | null | undefined): SkyHemisphereChoice {
  return value === 'north' || value === 'south' ? value : null
}

/** South of the equator gets the southern seasons. */
export function hemisphereForLatitude(latitude: number | null | undefined): SkyHemisphere {
  return typeof latitude === 'number' && latitude < 0 ? 'south' : 'north'
}

/** The account's choice, then the old device choice, then where they plan from. */
export function resolveSkyHemisphere(input: {
  accountChoice: SkyHemisphereChoice
  deviceChoice: SkyHemisphereChoice
  latitude: number | null | undefined
}): SkyHemisphere {
  return input.accountChoice ?? input.deviceChoice ?? hemisphereForLatitude(input.latitude)
}

const OPPOSITE_SEASON: Record<SkySeason, SkySeason> = {
  spring: 'autumn',
  summer: 'winter',
  autumn: 'spring',
  winter: 'summer',
}

/** The season from the Sun's ecliptic longitude in degrees (0 = 0° Aries). */
export function skySeasonForSunLongitude(longitude: number, hemisphere: SkyHemisphere = 'north'): SkySeason {
  const lon = ((longitude % 360) + 360) % 360
  const northern: SkySeason = lon < 90 ? 'spring' : lon < 180 ? 'summer' : lon < 270 ? 'autumn' : 'winter'
  return hemisphere === 'south' ? OPPOSITE_SEASON[northern] : northern
}
