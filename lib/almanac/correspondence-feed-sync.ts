/**
 * correspondence-feed-sync.ts
 *
 * Pulls Prismarium's correspondence feed into Kairos's `correspondence_feed`
 * table. Pure orchestration over two injected seams (a fetch and a store), so
 * it can be tested without a network or database; the Supabase store lives in
 * correspondence-feed-store.server.ts and the cron route wires them.
 *
 * - Incremental by default: asks for items updated after `synced_through`.
 * - Weekly full sync (or when forced): reads everything, then removes any row
 *   the feed no longer lists (hard-deleted or merged entries never arrive as
 *   tombstones). A full sync that returns nothing sweeps nothing.
 * - A failed run leaves the last good copy in place and records the error.
 *
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 1b).
 */

import {
  CORRESPONDENCE_BUCKET_BY_CATEGORY,
  CORRESPONDENCE_FEED_CATEGORIES,
  CORRESPONDENCE_FEED_SECRET_HEADER,
  CORRESPONDENCE_FEED_VERSION,
  type CorrespondenceBucket,
  type CorrespondenceFeedItem,
  type CorrespondenceFeedPage,
  type FeedCaution,
} from '../../types/correspondence-feed.ts'

export type SyncResult<T> = { success: true; data: T } | { success: false; error: string }

export interface FeedRow {
  id: string
  slug: string
  name: string
  category: string
  bucket: CorrespondenceBucket
  type_label: string | null
  teaser: string
  cautions: FeedCaution[]
  planets: string[]
  signs: string[]
  elements: string[]
  intentions: string[]
  festival: string | null
  entry_url: string
  source_updated_at: string
  synced_at: string
}

export interface FeedSyncState {
  synced_through: string | null
  last_full_sync_at: string | null
}

export interface FeedSyncPatch {
  synced_through?: string | null
  last_full_sync_at?: string
  last_success_at?: string
  last_error?: string | null
  last_error_at?: string
  last_item_count?: number
}

export interface FeedStore {
  readState(): Promise<FeedSyncState>
  upsert(rows: FeedRow[]): Promise<void>
  remove(ids: string[]): Promise<void>
  /** Delete every row whose id is not in `keep`; returns how many were removed. */
  sweep(keep: Set<string>): Promise<number>
  writeState(patch: FeedSyncPatch): Promise<void>
}

export type FeedFetch = (url: string, init: { headers: Record<string, string> }) => Promise<{
  ok: boolean
  status: number
  json(): Promise<unknown>
}>

export interface SyncOptions {
  baseUrl: string
  secret: string
  store: FeedStore
  fetch: FeedFetch
  now?: Date
  /** Force a full sync with a sweep. Otherwise full when the last one is older than a week. */
  full?: boolean
  maxPages?: number
}

export interface SyncSummary {
  full: boolean
  pages: number
  upserted: number
  removed: number
  swept: number
  syncedThrough: string | null
}

const FULL_SYNC_EVERY_MS = 7 * 86_400_000
const UPSERT_BATCH = 200
const KNOWN_CATEGORIES = new Set<string>(CORRESPONDENCE_FEED_CATEGORIES)

function isPage(value: unknown): value is CorrespondenceFeedPage {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return Array.isArray(v.items) && 'nextCursor' in v && 'version' in v
}

export function toFeedRow(item: CorrespondenceFeedItem, syncedAt: string): FeedRow | null {
  if (!KNOWN_CATEGORIES.has(item.category)) return null
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    category: item.category,
    bucket: CORRESPONDENCE_BUCKET_BY_CATEGORY[item.category],
    type_label: item.typeLabel,
    teaser: (item.teaser ?? '').slice(0, 160),
    cautions: Array.isArray(item.cautions) ? item.cautions : [],
    planets: item.planets ?? [],
    signs: item.signs ?? [],
    elements: item.elements ?? [],
    intentions: item.intentions ?? [],
    festival: item.festival ?? null,
    entry_url: item.entryUrl,
    source_updated_at: item.updatedAt,
    synced_at: syncedAt,
  }
}

export async function syncCorrespondenceFeed(opts: SyncOptions): Promise<SyncResult<SyncSummary>> {
  const now = opts.now ?? new Date()
  const nowIso = now.toISOString()
  const maxPages = opts.maxPages ?? 50
  try {
    const state = await opts.store.readState()
    const full =
      opts.full === true ||
      !state.synced_through ||
      !state.last_full_sync_at ||
      now.getTime() - Date.parse(state.last_full_sync_at) >= FULL_SYNC_EVERY_MS

    const base = opts.baseUrl.replace(/\/+$/, '')
    const seen = new Set<string>()
    let cursor: string | null = null
    let pages = 0
    let upserted = 0
    let removed = 0
    let syncedThrough: string | null = full ? null : state.synced_through

    do {
      const params = new URLSearchParams()
      if (!full && state.synced_through) params.set('since', state.synced_through)
      if (cursor) params.set('cursor', cursor)
      const res = await opts.fetch(`${base}/api/feeds/correspondences?${params.toString()}`, {
        headers: { [CORRESPONDENCE_FEED_SECRET_HEADER]: opts.secret, accept: 'application/json' },
      })
      if (!res.ok) throw new Error(`Prismarium feed answered ${res.status}`)
      const page = await res.json()
      if (!isPage(page)) throw new Error('Prismarium feed returned an unexpected shape')
      if (page.version !== CORRESPONDENCE_FEED_VERSION) {
        throw new Error(`Prismarium feed version ${String(page.version)} is not supported (expected ${CORRESPONDENCE_FEED_VERSION})`)
      }

      const live: FeedRow[] = []
      const gone: string[] = []
      for (const item of page.items) {
        seen.add(item.id)
        if (item.removed) {
          gone.push(item.id)
          continue
        }
        const row = toFeedRow(item, nowIso)
        if (row) live.push(row)
      }
      for (let i = 0; i < live.length; i += UPSERT_BATCH) await opts.store.upsert(live.slice(i, i + UPSERT_BATCH))
      if (gone.length) await opts.store.remove(gone)
      upserted += live.length
      removed += gone.length
      if (page.syncedThrough && (!syncedThrough || page.syncedThrough > syncedThrough)) syncedThrough = page.syncedThrough

      cursor = page.nextCursor
      pages += 1
      if (pages >= maxPages && cursor) throw new Error(`Stopped after ${maxPages} pages; the feed may be larger than expected`)
    } while (cursor)

    // Tombstoned items are "seen" but must not survive the sweep.
    let swept = 0
    if (full && seen.size > 0) {
      const keep = new Set(seen)
      swept = await opts.store.sweep(keep)
    }

    await opts.store.writeState({
      synced_through: syncedThrough,
      ...(full ? { last_full_sync_at: nowIso } : {}),
      last_success_at: nowIso,
      last_error: null,
      last_item_count: upserted,
    })
    return { success: true, data: { full, pages, upserted, removed, swept, syncedThrough } }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    try {
      await opts.store.writeState({ last_error: message, last_error_at: nowIso })
    } catch {
      // Recording the failure is best-effort; the original error is what matters.
    }
    return { success: false, error: message }
  }
}
