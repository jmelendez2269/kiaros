import { memoryTitles } from '@/lib/insights/memory-titles'

const GENERIC = /^(?:journal entry|saved conversation|untitled(?: entry)?)$/i

/** A memory's own name: its title, or a short phrase from its words. */
export function memoryName(input: {
  id: string
  title?: string | null
  body?: string | null
  fallback: string
}): string {
  const named = memoryTitles([{ id: input.id, title: input.title ?? null, body: input.body ?? null }]).get(input.id)
  if (named && named !== 'Personal note' && !GENERIC.test(named)) return named
  const words = (input.body ?? '').replace(/\s+/g, ' ').trim()
  if (!words) return input.fallback
  return words.length > 72 ? `${words.slice(0, 71).trimEnd()}…` : words
}

export function isGenericMemoryLabel(label: string): boolean {
  return GENERIC.test(label.trim())
}
