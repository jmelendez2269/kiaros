/**
 * One colour per feature, shared by the sidebar, the page wash and any card
 * that points at a feature. Keys match the sidebar's nav keys ('year' is the
 * Calendar item). Values are hex so callers can append alpha (`${tone}40`).
 */
import { K } from './tokens'

export type FeatureKey =
  | 'today'
  | 'insights'
  | 'journal'
  | 'stelloquy'
  | 'year'
  | 'blueprint'
  | 'self'
  | 'goalsStudy'

export const FEATURE_TONE: Record<FeatureKey, string> = {
  today: K.ember,
  insights: K.prism,
  journal: K.copper,
  stelloquy: K.stelloBlueSoft,
  year: K.rose,
  blueprint: K.mint,
  self: K.coral,
  goalsStudy: K.starlight,
}

/** "r g b" for a #rrggbb hex, for `rgb(var(--feature-rgb) / a)` in CSS. */
export function hexToRgbTriple(hex: string): string {
  const n = Number.parseInt(hex.replace('#', ''), 16)
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`
}

/** Pages that belong to Insights: reviews, patterns, look back, unwrapped. */
export function isInsightsPath(pathname: string): boolean {
  return (
    pathname.startsWith('/reviews') ||
    pathname.startsWith('/period-review') ||
    pathname.startsWith('/insights') ||
    pathname.startsWith('/reflections') ||
    pathname.startsWith('/journal/patterns') ||
    pathname.startsWith('/journal/look-back') ||
    pathname.startsWith('/year/unwrapped')
  )
}

/**
 * The feature a page belongs to, following the sidebar's grouping, or null
 * for pages outside the main sections (settings).
 */
export function featureForPath(
  pathname: string,
  opts: { calendarDayEnabled?: boolean; goalsIaEnabled?: boolean } = {},
): FeatureKey | null {
  if (isInsightsPath(pathname)) return 'insights'
  if (opts.calendarDayEnabled && pathname.startsWith('/calendar/month')) return 'year'
  if (pathname.startsWith('/today')) return 'today'
  if (pathname.startsWith('/planner') || pathname.startsWith('/calendar')) {
    return opts.calendarDayEnabled ? 'today' : 'year'
  }
  if (pathname.startsWith('/journal')) return 'journal'
  if (pathname.startsWith('/oracle')) return 'stelloquy'
  if (pathname === '/forecasts' || pathname.startsWith('/forecasts/') || pathname.startsWith('/year') || pathname.startsWith('/look-ahead')) return 'year'
  if (pathname.startsWith('/blueprint')) return 'blueprint'
  if (pathname.startsWith('/areas') || pathname.startsWith('/curriculum')) {
    return opts.goalsIaEnabled ? 'goalsStudy' : 'self'
  }
  if (pathname.startsWith('/self') || pathname.startsWith('/human-design')) return 'self'
  return null
}

// ── Accent ramps ────────────────────────────────────────────────────────────
// The app's primary accent ("leather" in Tailwind, copper/brick/violet in K)
// is violet. Inside a section it takes that section's hue instead, built as a
// ramp around the feature tone so lighter and deeper uses keep their roles.

type Hsl = { h: number; s: number; l: number }

function hexToHsl(hex: string): Hsl {
  const n = Number.parseInt(hex.replace('#', ''), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l: l * 100 }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h *= 60
  return { h, s: s * 100, l: l * 100 }
}

function hslToHex({ h, s, l }: Hsl): string {
  const sat = s / 100
  const lig = l / 100
  const a = sat * Math.min(lig, 1 - lig)
  const f = (k: number) => {
    const n = (k + h / 30) % 12
    const c = lig - a * Math.max(-1, Math.min(n - 3, 9 - n, 1))
    return Math.round(c * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const triple = ({ h, s, l }: Hsl) => `${h.toFixed(0)} ${s.toFixed(0)}% ${l.toFixed(0)}%`

function shade(base: Hsl, dl: number, ds = 0): Hsl {
  return { h: base.h, s: clamp(base.s + ds, 0, 100), l: clamp(base.l + dl, 18, 94) }
}

/**
 * Deeper shades sit at fixed lightness, as the violet ramp does (leather-500
 * at 56%, brick at 48%), so a fill keeps light text readable whatever the hue.
 */
function deepShade(base: Hsl, l: number, maxS: number): Hsl {
  return { h: base.h, s: Math.min(base.s, maxS), l }
}
const lightShade = (base: Hsl, l: number): Hsl => ({ h: base.h, s: base.s, l: Math.max(base.l, l) })

export interface FeatureAccent {
  /** The feature tone itself (K.copper's role). */
  base: string
  /** Lighter, for text links and labels (K.copperHi / K.violetDim). */
  hi: string
  /** Deeper, for fills and outlines (K.brickHi / K.violetOutline). */
  deep: string
  /** Deepest, for solid fills under light text (K.brick). */
  deeper: string
}

export function featureAccent(feature: FeatureKey): FeatureAccent {
  const base = hexToHsl(FEATURE_TONE[feature])
  return {
    base: FEATURE_TONE[feature],
    hi: hslToHex(lightShade(base, Math.min(base.l + 10, 84))),
    deep: hslToHex(deepShade(base, 52, 62)),
    deeper: hslToHex(deepShade(base, 42, 54)),
  }
}

export const FEATURE_ACCENT: Record<FeatureKey, FeatureAccent> = Object.fromEntries(
  (Object.keys(FEATURE_TONE) as FeatureKey[]).map((k) => [k, featureAccent(k)]),
) as Record<FeatureKey, FeatureAccent>

/**
 * CSS custom properties that re-point the violet accent at a feature's hue.
 * Journal is already violet, so it keeps the theme's own accent.
 */
export function featureAccentVars(feature: FeatureKey): Record<string, string> {
  const tone = FEATURE_TONE[feature]
  const vars: Record<string, string> = {
    '--feature-tone': tone,
    '--feature-rgb': hexToRgbTriple(tone),
  }
  if (feature === 'journal') return vars
  const base = hexToHsl(tone)
  const accent = FEATURE_ACCENT[feature]
  return {
    ...vars,
    '--leather-500': triple(deepShade(base, 52, 62)),
    '--leather-400': triple(base),
    '--leather-300': triple(lightShade(base, Math.min(base.l + 10, 84))),
    '--leather-200': triple(lightShade(base, Math.min(base.l + 18, 90))),
    '--accent': triple(shade(base, 4)),
    '--ring': triple(deepShade(base, 62, 70)),
    '--almanac-copper': accent.base,
    '--almanac-copper-hi': accent.hi,
    '--almanac-violet-dim': accent.hi,
    '--almanac-violet-outline': accent.deep,
    '--almanac-brick-hi': accent.deep,
    '--almanac-brick': accent.deeper,
  }
}
