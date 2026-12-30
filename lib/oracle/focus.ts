/** Carries the item an "Ask Stelloquy" button points at from the click to the request. */
import type { Focus, Source } from '../context/select'

const KEY = 'kiaros.oracle.focus'

export function writeFocus(focus: Focus | null) {
  try { if (focus) sessionStorage.setItem(KEY, JSON.stringify(focus)); else sessionStorage.removeItem(KEY) } catch { /* storage unavailable */ }
}
export function consumeFocus(): Focus | null {
  try { const v = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return v ? (JSON.parse(v) as Focus) : null } catch { return null }
}

/** Sources the server attached to one answer. */
export function sourcesIn(metadata: unknown): Source[] {
  const list = (metadata as { sources?: unknown } | undefined)?.sources
  return Array.isArray(list) ? list.filter((s): s is Source => !!s && typeof s.label === 'string' && typeof s.kind === 'string' && typeof s.href === 'string' && s.href.startsWith('/') && !s.href.startsWith('//')) : []
}
