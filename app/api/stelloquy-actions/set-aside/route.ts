import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { requireStelloquyActionAccess } from '@/lib/stelloquy-actions/access'
import { listSetAside, restoreSetAside } from '@/lib/stelloquy-actions/proposals'
import { setAsideRestoreSchema } from '@/lib/stelloquy-actions/schemas'

export async function GET() {
  const access = await requireStelloquyActionAccess()
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
  try {
    const supabase = await createServerSupabase()
    const items = await listSetAside(supabase, access.profileId)
    return NextResponse.json({
      items: items.map((item) => ({
        id: item.id,
        title: String(item.snapshot.title ?? ''),
        itemDate: String(item.snapshot.item_date ?? ''),
      })),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Set aside items could not load.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const access = await requireStelloquyActionAccess()
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
  try {
    const body = setAsideRestoreSchema.parse(await req.json())
    const row = await restoreSetAside(access.profileId, body.id)
    return NextResponse.json({
      id: row.id,
      restored: true,
      title: String(row.snapshot.title ?? ''),
      itemDate: String(row.snapshot.item_date ?? ''),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'That item could not be put back.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
