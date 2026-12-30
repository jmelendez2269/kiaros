import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'
import { loadEdges, loadItems } from '@/lib/connections/load'
import { adjacent, kind, type Item } from '@/lib/connections/model'
import { title } from '@/lib/connections/explorer'
import type { Review } from './reviews'

export type TopicHistory = { reviews: Review[]; links: { id: string; key: string; label: string }[] }

/** The member's own reviews and links for these topics, read through RLS. */
export async function loadTopicHistory(ids: string[]) {
  const history: Record<string, TopicHistory> = {}
  if (!ids.length) return { history, memories: [] as Item[], failed: false }
  const db = await createServerSupabase()
  const [reviews, edges, items] = await Promise.all([
    db.from('forecast_passage_reviews').select('id,moment_id,outcome,reflection,reviewed_on,created_at')
      .in('moment_id', ids).order('created_at', { ascending: false }),
    loadEdges().catch(() => null),
    loadItems().catch(() => null),
  ])
  if (reviews.error) console.error('[forecasts] topic history failed', { code: reviews.error.code })
  const index = new Map((items ?? []).map((i) => [i.key, i]))
  for (const id of ids) {
    history[id] = {
      reviews: (reviews.data ?? []).filter((r) => r.moment_id === id) as Review[],
      links: adjacent(edges ?? [], 'take:' + id).flatMap((l) => {
        const item = index.get(l.key)
        return item ? [{ id: l.id, key: l.key, label: title(item) }] : []
      }),
    }
  }
  const memories = (items ?? [])
    .filter((i) => kind(i.key) === 'entry' || (kind(i.key) === 'moment' && !['Study', 'Constellation'].includes(i.detail ?? '')))
    .sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))
  return { history, memories, failed: !!reviews.error || !edges || !items }
}
