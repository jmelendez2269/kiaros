import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import type { FeedRow, FeedStore, FeedSyncPatch, FeedSyncState } from './correspondence-feed-sync'

const DELETE_CHUNK = 200

/** Supabase-backed store for the correspondence feed (service-role client only). */
export function createCorrespondenceFeedStore(admin: SupabaseClient): FeedStore {
  return {
    async readState(): Promise<FeedSyncState> {
      const { data, error } = await admin
        .from('correspondence_feed_sync')
        .select('synced_through, last_full_sync_at')
        .eq('id', 1)
        .maybeSingle()
      if (error) throw new Error(`Could not read sync state: ${error.message}`)
      return {
        synced_through: (data?.synced_through as string | null) ?? null,
        last_full_sync_at: (data?.last_full_sync_at as string | null) ?? null,
      }
    },

    async upsert(rows: FeedRow[]) {
      if (!rows.length) return
      const { error } = await admin.from('correspondence_feed').upsert(rows, { onConflict: 'id' })
      if (error) throw new Error(`Could not save correspondences: ${error.message}`)
    },

    async remove(ids: string[]) {
      for (let i = 0; i < ids.length; i += DELETE_CHUNK) {
        const { error } = await admin.from('correspondence_feed').delete().in('id', ids.slice(i, i + DELETE_CHUNK))
        if (error) throw new Error(`Could not remove correspondences: ${error.message}`)
      }
    },

    async sweep(keep: Set<string>) {
      const { data, error } = await admin.from('correspondence_feed').select('id')
      if (error) throw new Error(`Could not list correspondences: ${error.message}`)
      const stale = (data ?? []).map((r) => r.id as string).filter((id) => !keep.has(id))
      await this.remove(stale)
      return stale.length
    },

    async writeState(patch: FeedSyncPatch) {
      const { error } = await admin
        .from('correspondence_feed_sync')
        .upsert({ id: 1, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'id' })
      if (error) throw new Error(`Could not save sync state: ${error.message}`)
    },
  }
}
