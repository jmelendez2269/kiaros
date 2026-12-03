/**
 * Marking patterns as opened from the browser. The record lives in
 * user_pattern_opens (so it holds on every device); this module also keeps
 * the ids opened during this visit, so every "new" list and mark on screen
 * clears at once without waiting for a reload. Browser-only.
 */

/** An established pattern as the "new patterns" list shows it: name and count only. */
export interface NewPatternCandidate {
  id: string
  label: string
  count: number
}

const PATTERNS_OPENED_EVENT = 'kairos:patterns-opened'
const openedThisVisit = new Set<string>()

export function openedThisVisitHas(id: string): boolean {
  return openedThisVisit.has(id)
}

export function markPatternsOpened(ids: readonly string[]) {
  const fresh = ids.filter((id) => !openedThisVisit.has(id))
  if (fresh.length === 0) return
  for (const id of fresh) openedThisVisit.add(id)
  window.dispatchEvent(new Event(PATTERNS_OPENED_EVENT))
  // keepalive: the member is often following a link away as this is sent.
  void fetch('/api/insights/patterns/opened', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: fresh }),
    keepalive: true,
  }).catch(() => {
    // Not recorded: the pattern shows as new again on the next visit, which is harmless.
  })
}

/** Calls listener whenever a pattern is marked opened on this page. Returns the cleanup. */
export function onPatternsOpened(listener: () => void): () => void {
  window.addEventListener(PATTERNS_OPENED_EVENT, listener)
  return () => window.removeEventListener(PATTERNS_OPENED_EVENT, listener)
}
