import 'server-only'
import { loadEdges } from '@/lib/connections/load'
import { withReferences } from '@/lib/connections/model'
import { cache } from 'react'
import { createServerSupabase } from '@/lib/supabase/server'
import type { Reference } from './model'

// Notes and reflections stay on the library page.
export const loadReferences = cache(async (): Promise<Reference[]> => {
  const db = await createServerSupabase()
  const { data, error } = await db
    .from('forecasts')
    .select('id,title,astrologer,starts,ends,cadence,revisit')
    .order('starts', { ascending: false })
  if (error) return []
  return withReferences(data, await loadEdges().catch(() => []))
})
