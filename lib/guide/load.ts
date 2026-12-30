import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'

/** Which first steps a new member has already taken. Only whether a record exists is read. */
export async function stepsTaken(profileId: string) {
  try {
    const db = await createServerSupabase()
    const any = async (table: string) => {
      const { data, error } = await db.from(table).select('id').eq('user_id', profileId).limit(1)
      // If a table can't be read, don't invite the member to something that may not open.
      return !!error || !!data?.length
    }
    const [journal, forecast, study] = await Promise.all([any('journal_entries'), any('followed_forecasts'), any('personal_studies')])
    return { journal, forecast, study }
  } catch {
    return { forecast: true, study: true }
  }
}
