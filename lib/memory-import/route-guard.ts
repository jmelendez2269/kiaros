import 'server-only'
import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { memberHasOracleAccess } from '@/lib/commerce/member-oracle-access'
import type { ProductEntitlementRecord } from '@/lib/commerce/entitlements'
import { isMemoryImportEnabled } from '@/lib/feature-flags'
import { createServerSupabase } from '@/lib/supabase/server'
import { memoryImportCopy } from '@/lib/copy/memory-import'

export type MemoryImportGuard =
  | { ok: true; profileId: string; hasOracleAccess: boolean }
  | { ok: false; response: NextResponse }

/**
 * Shared gate for every memory-import route: signed in and flag on. Adding
 * memories (or switching one on) also needs an active plan with Stelloquy,
 * the only reader of imported memories. Listing, editing, switching off and
 * deleting do not, so a member whose access lapsed can still manage or
 * remove what they imported.
 */
export async function guardMemoryImportRoute(
  options: { requireOracle: boolean } = { requireOracle: true },
): Promise<MemoryImportGuard> {
  const { userId } = await auth()
  if (!userId) {
    return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  if (!isMemoryImportEnabled()) {
    return {
      ok: false,
      response: NextResponse.json({ error: memoryImportCopy.errors.notAvailable }, { status: 404 }),
    }
  }

  // Reading, editing and deleting your own imports never needs an active plan.
  if (options.requireOracle) {
    const accessError = await requireActivePlannerAccess(userId)
    if (accessError) return { ok: false, response: accessError }
  }

  const supabase = await createServerSupabase()
  const { data: profile } = await supabase.from('user_profiles').select('id').maybeSingle()
  if (!profile) {
    return {
      ok: false,
      response: NextResponse.json({ error: memoryImportCopy.errors.profileNotFound }, { status: 404 }),
    }
  }
  const profileId = profile.id as string

  const { data: entitlements } = await supabase
    .from('product_entitlements')
    .select('*')
    .eq('user_id', profileId)
  const hasOracleAccess = await memberHasOracleAccess(
    profileId,
    (entitlements ?? []) as ProductEntitlementRecord[],
  )
  if (options.requireOracle && !hasOracleAccess) {
    return {
      ok: false,
      response: NextResponse.json({ error: memoryImportCopy.errors.needsStelloquy }, { status: 403 }),
    }
  }

  return { ok: true, profileId, hasOracleAccess }
}
