import { addUtcDays, clampDate, daysBetween } from './dates'
import type { TimelineZoom } from './types'

export const ZOOM_SPAN_DAYS: Record<TimelineZoom, number> = {
  months: 240,
  years: 365 * 6,
  decades: 365 * 40,
}

/** Daily or near-daily transit sampling stays inside this many days, centred on the selected date. */
export const TRANSIT_DETAIL_DAYS = 400

export function windowAround(
  center: string,
  spanDays: number,
  min: string,
  max: string,
): { from: string; to: string } {
  const half = Math.round(spanDays / 2)
  let from = addUtcDays(center, -half)
  let to = addUtcDays(center, half)
  if (from < min) {
    to = addUtcDays(to, daysBetween(from, min))
    from = min
  }
  if (to > max) {
    from = addUtcDays(from, -daysBetween(max, to))
    to = max
  }
  return { from: clampDate(from, min, max), to: clampDate(to, min, max) }
}

export function windowForZoom(
  date: string,
  zoom: TimelineZoom,
  min: string,
  max: string,
): { from: string; to: string } {
  return windowAround(date, ZOOM_SPAN_DAYS[zoom], min, max)
}

/** Inclusive range that always contains `date`, even when a caller sends a stale from/to. */
export function coverDate(from: string, to: string, date: string, min: string, max: string): { from: string; to: string } {
  let start = clampDate(from, min, max)
  let end = clampDate(to, min, max)
  if (start > end) [start, end] = [end, start]
  if (date < start) start = clampDate(date, min, max)
  if (date > end) end = clampDate(date, min, max)
  return { from: start, to: end }
}

export function transitDetailWindow(
  date: string,
  spanFrom: string,
  spanTo: string,
): { from: string; to: string; partial: boolean } {
  const span = daysBetween(spanFrom, spanTo)
  if (span <= TRANSIT_DETAIL_DAYS) {
    return { from: spanFrom, to: spanTo, partial: false }
  }
  const around = windowAround(date, TRANSIT_DETAIL_DAYS, spanFrom, spanTo)
  return { ...around, partial: around.from > spanFrom || around.to < spanTo }
}

/** Visible record span: caller range if given, otherwise the zoom window around the selected date. Always covers that date. */
export function resolveDetailRange(opts: {
  from?: string
  to?: string
  date: string
  zoom?: TimelineZoom
  horizonFrom: string
  horizonTo: string
}): { from: string; to: string; date: string } {
  const date = clampDate(opts.date, opts.horizonFrom, opts.horizonTo)
  const zoom = opts.zoom ?? 'years'
  const fallback = windowForZoom(date, zoom, opts.horizonFrom, opts.horizonTo)
  const covered = coverDate(opts.from ?? fallback.from, opts.to ?? fallback.to, date, opts.horizonFrom, opts.horizonTo)
  return { ...covered, date }
}
