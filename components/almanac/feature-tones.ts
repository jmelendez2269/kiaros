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
  if (
    pathname.startsWith('/today') ||
    pathname.startsWith('/planner') ||
    pathname.startsWith('/calendar')
  ) {
    return 'today'
  }
  if (pathname.startsWith('/journal')) return 'journal'
  if (pathname.startsWith('/oracle')) return 'stelloquy'
  if (pathname.startsWith('/year') || pathname.startsWith('/look-ahead')) return 'year'
  if (pathname.startsWith('/blueprint')) return 'blueprint'
  if (pathname.startsWith('/areas') || pathname.startsWith('/curriculum')) {
    return opts.goalsIaEnabled ? 'goalsStudy' : 'self'
  }
  if (pathname.startsWith('/self') || pathname.startsWith('/human-design')) return 'self'
  return null
}
