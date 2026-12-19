import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { progress, visitSchema } from '@/lib/onboarding/first-visit'

export async function PATCH(request: Request) {
  const {userId} = await auth()
  if (!userId) return NextResponse.json({}, {status:401})
  const denied = await requireActivePlannerAccess(userId)
  if (denied) return denied
  const body = await request.json().catch(()=>null)
  const changes = progress.safeParse(body?.patch)
  if (!changes.success) return NextResponse.json({}, {status:400})
  const admin = createAdminSupabase()
  const {data} = await admin.from('user_profiles').select('id, first_visit').eq('clerk_user_id',userId).single()
  const current = visitSchema.safeParse(data?.first_visit)
  if (!data || !current.success || body.revision !== current.data.revision) return NextResponse.json({}, {status:409})
  const next = {...current.data,...changes.data,revision:current.data.revision+1}
  if (next.completed && !next.added) return NextResponse.json({}, {status:400})
  const result = await admin.from('user_profiles').update({first_visit:next})
    .eq('id',data.id).eq('first_visit->>revision',String(current.data.revision)).select('id').maybeSingle()
  if (!result.data) return NextResponse.json({}, {status:409})
  return NextResponse.json(next)
}
