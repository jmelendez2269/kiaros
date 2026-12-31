/** Calendar helpers for the life timeline. Dates are YYYY-MM-DD. */

export const DAY_MS = 86_400_000

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value
}

export function utcNoon(iso: string): Date {
  return new Date(`${iso}T12:00:00.000Z`)
}

export function isoFromUtc(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function addUtcDays(iso: string, days: number): string {
  return isoFromUtc(new Date(utcNoon(iso).getTime() + days * DAY_MS))
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utcNoon(to).getTime() - utcNoon(from).getTime()) / DAY_MS)
}

export function clampDate(iso: string, min: string, max: string): string {
  if (iso < min) return min
  if (iso > max) return max
  return iso
}

export function minDate(a: string, b: string): string {
  return a < b ? a : b
}

export function maxDate(a: string, b: string): string {
  return a > b ? a : b
}

export function yearOf(iso: string): number {
  return Number.parseInt(iso.slice(0, 4), 10)
}

/** Inclusive overlap of [a0, a1] with [b0, b1]. */
export function rangesOverlap(a0: string, a1: string, b0: string, b1: string): boolean {
  return a0 <= b1 && b0 <= a1
}
