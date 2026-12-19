import 'server-only'
import { cache } from 'react'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { visitSchema } from './first-visit'

export const loadFirstVisit = cache(async (id: string) => {
  const {data} = await createAdminSupabase().from('user_profiles').select('first_visit').eq('id',id).maybeSingle()
  const parsed = visitSchema.safeParse(data?.first_visit)
  return parsed.success ? parsed.data : null
})
