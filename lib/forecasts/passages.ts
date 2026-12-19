import type { Review } from './reviews'
export type PassageReview = Review & { passage: string }

// Preserve the exact wording. Break at line and sentence boundaries, including untagged uploads.
export function passages(text: string) {
  const parts = text
    .split(/(?:\r?\n)+|(?<=[.!?。！？])\s+/u)
    .map((s) => s.trim())
    .filter(Boolean)
  const rows: string[] = []
  for (let part of parts) {
    while (part.length > 4000) {
      const previous = part.lastIndexOf(' ', 4000)
      const cut = previous >= 2000 ? previous : /[\uD800-\uDBFF]/.test(part[3999]) ? 3999 : 4000
      rows.push(part.slice(0, cut).trim())
      part = part.slice(cut).trim()
    }
    if (part) rows.push(part)
  }
  return [...new Set(rows)]
}
