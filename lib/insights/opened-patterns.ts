/**
 * Which established patterns the member has opened, kept in this browser.
 * A pattern is "new" on Insights and Patterns until it is opened or marked
 * as seen. Browser-only: call from effects and event handlers.
 */

/** An established pattern as the "new patterns" list shows it: name and count only. */
export interface NewPatternCandidate {
  id: string
  label: string
  count: number
}

export const PATTERNS_OPENED_EVENT = 'kairos:patterns-opened'

const KEY_PREFIX = 'kairos:opened-patterns:v1'
/** What the old new-pattern pop-up had already announced; seeds the first read. */
const LEGACY_KEY_PREFIX = 'kairos:seen-pattern-discoveries:v1'

function readIds(key: string): Set<string> | null {
  try {
    const stored = window.localStorage.getItem(key)
    if (stored === null) return null
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return null
    return new Set(parsed.filter((value): value is string => typeof value === 'string'))
  } catch {
    return null
  }
}

function writeIds(scope: string, ids: Set<string>) {
  try {
    window.localStorage.setItem(`${KEY_PREFIX}:${scope}`, JSON.stringify(Array.from(ids)))
  } catch {
    // Storage can be full or blocked; patterns then stay marked new this visit.
  }
}

/**
 * The opened set. On the first read in this browser nothing already on file
 * is called new: the set starts from what the old pop-up announced, or else
 * from every pattern the member has now (`currentIds`).
 */
export function readOpenedPatterns(scope: string, currentIds: readonly string[]): Set<string> {
  const stored = readIds(`${KEY_PREFIX}:${scope}`)
  if (stored) return stored
  const seeded = readIds(`${LEGACY_KEY_PREFIX}:${scope}`) ?? new Set(currentIds)
  writeIds(scope, seeded)
  // Marks that read before the set existed treated everything as opened.
  window.dispatchEvent(new Event(PATTERNS_OPENED_EVENT))
  return seeded
}

/** The opened set if this browser has one yet, else null (read as "nothing is new"). */
export function readStoredOpenedPatterns(scope: string): Set<string> | null {
  return readIds(`${KEY_PREFIX}:${scope}`)
}

export function markPatternsOpened(scope: string, ids: readonly string[]) {
  if (!scope || ids.length === 0) return
  const opened = readIds(`${KEY_PREFIX}:${scope}`) ?? new Set<string>()
  const before = opened.size
  for (const id of ids) opened.add(id)
  if (opened.size === before) return
  writeIds(scope, opened)
  window.dispatchEvent(new Event(PATTERNS_OPENED_EVENT))
}

/** Re-reads when this tab or another marks a pattern opened. Returns the cleanup. */
export function onPatternsOpened(scope: string, listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === `${KEY_PREFIX}:${scope}`) listener()
  }
  window.addEventListener(PATTERNS_OPENED_EVENT, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(PATTERNS_OPENED_EVENT, listener)
    window.removeEventListener('storage', onStorage)
  }
}
