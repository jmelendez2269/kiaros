import { NextResponse } from 'next/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { loadBlueprintForYear } from '@/lib/blueprint/load'
import { requireStelloquyActionAccess } from '@/lib/stelloquy-actions/access'
import { restoreBlueprintVersion } from '@/lib/stelloquy-actions/proposals'
import { restoreBlueprintSchema } from '@/lib/stelloquy-actions/schemas'

export async function GET(req: Request) {
  const access = await requireStelloquyActionAccess()
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
  const planYear = Number(new URL(req.url).searchParams.get('planYear'))
  if (!Number.isInteger(planYear)) {
    return NextResponse.json({ error: 'A plan year is required.' }, { status: 400 })
  }
  const loaded = await loadBlueprintForYear(access.profileId, planYear, false)
  if (!loaded) return NextResponse.json({ error: 'That Blueprint year is not available.' }, { status: 403 })
  const admin = createAdminSupabase()
  const { data, error } = await admin
    .from('blueprints')
    .select('id, version, status, year_theme, generated_at')
    .eq('user_id', access.profileId)
    .eq('plan_year', planYear)
    .eq('status', 'ready')
    .order('version', { ascending: false })
    .limit(12)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ versions: data ?? [] })
}

export async function POST(req: Request) {
  const access = await requireStelloquyActionAccess()
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
  try {
    const body = restoreBlueprintSchema.parse(await req.json())
    const result = await restoreBlueprintVersion(access.profileId, body.planYear, body.version)
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'That version could not be restored.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
