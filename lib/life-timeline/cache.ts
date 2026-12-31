/** In-process cache for coarse lifetime layers. Fine for one server; not shared across instances. */

const TTL_MS = 30 * 60_000

interface Entry<T> {
  at: number
  value: T
}

const store = new Map<string, Entry<unknown>>()

export function cacheGet<T>(key: string): T | null {
  const hit = store.get(key)
  if (!hit) return null
  if (Date.now() - hit.at > TTL_MS) {
    store.delete(key)
    return null
  }
  return hit.value as T
}

export function cacheSet<T>(key: string, value: T): T {
  store.set(key, { at: Date.now(), value })
  if (store.size > 200) {
    const first = store.keys().next().value
    if (first) store.delete(first)
  }
  return value
}

export function cacheClear(): void {
  store.clear()
}
