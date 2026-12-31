import 'server-only'

import { collectiveCycles } from '@/lib/sky-cycles/load'

/** The sky event a forecast topic points at, named from our own tables. */
export function skyEventTitle(cycleId: string | null | undefined): string | null {
  if (!cycleId) return null
  const found = collectiveCycles().find((cycle) => cycle.id === cycleId)
  if (found) return found.title
  const [kind, planet, aspect, point] = cycleId.split(':')
  if (kind === 'personal' && planet && aspect && point) {
    return `${planet} ${aspect} your ${point}`
  }
  return null
}
