import 'server-only'

import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import { historyImportCopy } from './copy'
import { historyImportEnabled } from './flag'

export type HistoryGuard =
  | { ok: true; userId: string; profileId: string }
  | { ok: false; response: NextResponse }

export async function guardHistoryImport(options: { write: boolean }): Promise<HistoryGuard> {
  if (!historyImportEnabled()) {
    return { ok: false, response: NextResponse.json({ error: historyImportCopy.errors.notAvailable }, { status: 404 }) }
  }
  const { userId } = await auth()
  if (!userId) {
    return { ok: false, response: NextResponse.json({ error: historyImportCopy.errors.signIn }, { status: 401 }) }
  }
  if (options.write) {
    const accessError = await requireActivePlannerAccess(userId)
    if (accessError) return { ok: false, response: accessError }
  }
  const supabase = await createServerSupabase()
  const { data: profile } = await supabase.from('user_profiles').select('id').maybeSingle()
  if (!profile) {
    return { ok: false, response: NextResponse.json({ error: historyImportCopy.errors.profile }, { status: 404 }) }
  }
  return { ok: true, userId, profileId: profile.id as string }
}
