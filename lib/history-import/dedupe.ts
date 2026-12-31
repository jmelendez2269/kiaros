/** Stable short key so the same piece is not queued twice. */

export function normalizeForDedupe(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 240)
}

export function dedupeKey(parts: {
  source: string
  date: string | null
  title?: string | null
  body: string
}): string {
  const raw = [parts.source, parts.date ?? '', normalizeForDedupe(parts.title ?? ''), normalizeForDedupe(parts.body)].join('|')
  return fnv1a(raw)
}

function fnv1a(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0') + input.length.toString(16).padStart(4, '0')
}
