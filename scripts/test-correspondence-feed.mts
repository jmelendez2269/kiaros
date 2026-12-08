/**
 * Correspondence feed: sync orchestration (fake fetch + in-memory store) and
 * the picker. Plan: docs/planning/sky-timing-almanac-plan.md (Phase 1b).
 */

import assert from 'node:assert/strict'
import {
  syncCorrespondenceFeed,
  toFeedRow,
  type FeedRow,
  type FeedStore,
  type FeedSyncPatch,
  type FeedSyncState,
} from '../lib/almanac/correspondence-feed-sync.ts'
import { pickCorrespondences, scoreCandidate, type PickCandidate } from '../lib/almanac/pick-correspondences.ts'
import {
  CORRESPONDENCE_FEED_SECRET_HEADER,
  type CorrespondenceFeedItem,
  type CorrespondenceFeedPage,
} from '../types/correspondence-feed.ts'

// ─── Fixtures ───────────────────────────────────────────────────────────────
let n = 0
function item(partial: Partial<CorrespondenceFeedItem> & { name: string }): CorrespondenceFeedItem {
  n += 1
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    slug: partial.name.toLowerCase().replace(/\s+/g, '-'),
    category: 'stone',
    typeLabel: null,
    teaser: `${partial.name} teaser.`,
    cautions: [],
    planets: [],
    signs: [],
    elements: [],
    intentions: [],
    festival: null,
    entryUrl: `https://prismarium.example/graph?type=correspondences&focus=${n}`,
    updatedAt: `2026-11-${String(10 + (n % 15)).padStart(2, '0')}T00:00:00.000Z`,
    removed: false,
    ...partial,
  }
}

class MemoryStore implements FeedStore {
  rows = new Map<string, FeedRow>()
  state: FeedSyncState & Record<string, unknown> = { synced_through: null, last_full_sync_at: null }
  async readState() { return { synced_through: this.state.synced_through, last_full_sync_at: this.state.last_full_sync_at } }
  async upsert(rows: FeedRow[]) { for (const r of rows) this.rows.set(r.id, r) }
  async remove(ids: string[]) { for (const id of ids) this.rows.delete(id) }
  async sweep(keep: Set<string>) { let k = 0; for (const id of [...this.rows.keys()]) if (!keep.has(id)) { this.rows.delete(id); k++ } return k }
  async writeState(patch: FeedSyncPatch) { Object.assign(this.state, patch) }
}

function fakeFetch(pages: CorrespondenceFeedPage[], calls: string[], secret = 's3cret') {
  return async (url: string, init: { headers: Record<string, string> }) => {
    calls.push(url)
    if (init.headers[CORRESPONDENCE_FEED_SECRET_HEADER] !== secret) return { ok: false, status: 401, json: async () => ({}) }
    const cursor = new URL(url).searchParams.get('cursor')
    const page = pages[cursor ? Number(cursor) : 0]
    return { ok: true, status: 200, json: async () => page }
  }
}

const page = (items: CorrespondenceFeedItem[], next: string | null): CorrespondenceFeedPage => ({
  version: 1,
  items,
  nextCursor: next,
  syncedThrough: items.length ? items.map((i) => i.updatedAt).sort().at(-1)! : null,
})

// ─── Full sync across two pages, then an incremental run with a tombstone ───
{
  const carnelian = item({ name: 'Carnelian', planets: ['Mars', 'Sun'], intentions: ['courage'] })
  const obsidian = item({ name: 'Obsidian', planets: ['Saturn'], signs: ['Scorpio'], intentions: ['release'] })
  const red = item({ name: 'Red', category: 'color', planets: ['Mars'] })
  const ginger = item({ name: 'Ginger', category: 'herb_garden', planets: ['Mars'], cautions: [{ kind: 'pregnancy', text: 'Avoid during pregnancy or breastfeeding.' }] })
  const deity = item({ name: 'Hecate', category: 'deity' as never }) // unknown category: skipped
  const store = new MemoryStore()
  const calls: string[] = []
  const now = new Date('2026-12-01T12:30:00Z')

  const first = await syncCorrespondenceFeed({
    baseUrl: 'https://prismarium.example/',
    secret: 's3cret',
    store,
    now,
    fetch: fakeFetch([page([carnelian, obsidian], '1'), page([red, ginger, deity], null)], calls),
  })
  assert.ok(first.success, JSON.stringify(first))
  assert.equal(first.data.full, true, 'first run is full')
  assert.equal(first.data.pages, 2)
  assert.equal(first.data.upserted, 4)
  assert.equal(store.rows.size, 4)
  assert.equal(store.rows.get(red.id)?.bucket, 'colour')
  assert.equal(store.rows.get(ginger.id)?.bucket, 'herb')
  assert.equal(store.rows.get(ginger.id)?.cautions[0].kind, 'pregnancy')
  assert.ok(calls[0].startsWith('https://prismarium.example/api/feeds/correspondences?'), calls[0])
  assert.ok(!calls[0].includes('since='), 'full sync sends no since')
  assert.equal(store.state.last_full_sync_at, now.toISOString())
  assert.equal(store.state.last_error, null)

  // Next day: incremental, obsidian unapproved (tombstone), carnelian updated.
  const calls2: string[] = []
  const later = new Date('2026-12-02T12:30:00Z')
  const second = await syncCorrespondenceFeed({
    baseUrl: 'https://prismarium.example',
    secret: 's3cret',
    store,
    now: later,
    fetch: fakeFetch([page([{ ...obsidian, removed: true, updatedAt: '2026-12-01T20:00:00.000Z' }, { ...carnelian, teaser: 'New teaser.', updatedAt: '2026-12-01T21:00:00.000Z' }], null)], calls2),
  })
  assert.ok(second.success)
  assert.equal(second.data.full, false)
  assert.ok(calls2[0].includes('since='), 'incremental sends since')
  assert.equal(store.rows.has(obsidian.id), false, 'tombstone removed')
  assert.equal(store.rows.get(carnelian.id)?.teaser, 'New teaser.')
  assert.equal(store.state.synced_through, '2026-12-01T21:00:00.000Z')

  // A week on: full sync sweeps rows the feed no longer lists (hard-deleted red).
  const third = await syncCorrespondenceFeed({
    baseUrl: 'https://prismarium.example',
    secret: 's3cret',
    store,
    now: new Date('2026-12-09T12:30:00Z'),
    fetch: fakeFetch([page([carnelian, ginger], null)], []),
  })
  assert.ok(third.success)
  assert.equal(third.data.full, true)
  assert.equal(third.data.swept, 1)
  assert.equal(store.rows.has(red.id), false)

  // Full sync that returns nothing must not wipe the table.
  const empty = await syncCorrespondenceFeed({ baseUrl: 'https://p.example', secret: 's3cret', store, full: true, fetch: fakeFetch([page([], null)], []) })
  assert.ok(empty.success)
  assert.equal(empty.data.swept, 0)
  assert.equal(store.rows.size, 2)

  // Failures keep the last good copy and record the error.
  const bad = await syncCorrespondenceFeed({ baseUrl: 'https://p.example', secret: 'wrong', store, fetch: fakeFetch([page([], null)], []) })
  assert.equal(bad.success, false)
  assert.equal(store.rows.size, 2)
  assert.match(String(store.state.last_error), /401/)

  const wrongVersion = await syncCorrespondenceFeed({
    baseUrl: 'https://p.example', secret: 's3cret', store,
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ version: 2, items: [], nextCursor: null, syncedThrough: null }) }),
  })
  assert.equal(wrongVersion.success, false)
  assert.match(String(store.state.last_error), /version 2/)

  assert.equal(toFeedRow(deity, 'x'), null, 'unknown categories are dropped')
}

// ─── Picker ────────────────────────────────────────────────────────────────
{
  const c = (name: string, bucket: PickCandidate['bucket'], planets: string[], signs: string[] = [], intentions: string[] = []): PickCandidate => ({
    id: name, name, bucket, teaser: '', cautions: [], planets, signs, intentions, entryUrl: `https://p/${name}`,
  })
  const pool: PickCandidate[] = [
    c('Red', 'colour', ['Mars']),
    c('Black', 'colour', ['Saturn'], [], ['banishing']),
    c('Green', 'colour', ['Venus']),
    c('Carnelian', 'stone', ['Mars', 'Sun'], ['Virgo'], ['courage']),
    c('Bloodstone', 'stone', ['Mars'], ['Aries']),
    c('Obsidian', 'stone', ['Saturn'], ['Scorpio'], ['release']),
    c('Lavender', 'herb', ['Mercury'], ['Virgo'], ['cleansing']),
    c('Basil', 'herb', ['Mars']),
  ]
  // Tue 1 Dec 2026: Mars's day, waning Virgo Moon, release favoured.
  const ctx = { dayRuler: 'Mars' as const, moonSign: 'Virgo' as const, phase: 'waning' as const, favouredIntentions: ['release' as const], seed: '2026-12-01:user-a' }
  const picks = pickCorrespondences(pool, ctx)
  assert.deepEqual(picks.map((p) => p.bucket), ['colour', 'stone', 'herb'])
  assert.equal(picks.find((p) => p.bucket === 'stone')?.item.name, 'Carnelian', 'Mars day + Virgo Moon wins')
  assert.deepEqual(picks.find((p) => p.bucket === 'stone')?.why, ["Mars's day", 'Moon in Virgo'])
  assert.equal(picks.find((p) => p.bucket === 'colour')?.item.name, 'Red')
  // Lavender (Virgo, 2) vs Basil (Mars, 3): Basil.
  assert.equal(picks.find((p) => p.bucket === 'herb')?.item.name, 'Basil')

  // Deterministic for the same seed; a bucket with nothing scoring ≥3 is hidden.
  assert.deepEqual(pickCorrespondences(pool, ctx), picks)
  const venusOnly = pickCorrespondences([c('Rose', 'herb', ['Venus'])], ctx)
  assert.equal(venusOnly.length, 0)

  // Ties rotate by seed.
  const ties = [c('A', 'stone', ['Mars']), c('B', 'stone', ['Mars']), c('C', 'stone', ['Mars']), c('D', 'stone', ['Mars'])]
  const chosen = new Set(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'].map((seed) => pickCorrespondences(ties, { ...ctx, seed, buckets: ['stone'] })[0].item.name))
  assert.ok(chosen.size >= 2, 'ties rotate across days')

  // Find a good time: the task and window planet lead.
  const task = scoreCandidate(c('Obsidian', 'stone', ['Saturn'], ['Scorpio'], ['release']), { ...ctx, task: { intention: 'release', windowPlanet: 'Saturn' } })
  assert.equal(task.why[0], 'for let go of something')
  assert.equal(task.why[1], 'Saturn hour')
  assert.ok(task.score >= 5)
}

console.log('correspondence feed: sync and picker OK')
