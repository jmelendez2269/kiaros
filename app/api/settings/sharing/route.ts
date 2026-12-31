import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'
import { CONSENT_COLUMNS, consentFrom, type SourceConsent } from '@/lib/context/consent'
import { loadOwnConsent } from '@/lib/context/load-consent'

const bodySchema = z.object({ source: z.enum(['checkIns', 'plans']), include: z.boolean() })
const SAVE_FAILED = "We couldn't save that. Please try again."

const view = ({ available, checkIns, plans }: SourceConsent) => NextResponse.json({ available, checkIns, plans })

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const consent = await loadOwnConsent(await createServerSupabase())
  if (consent.failed) return NextResponse.json({ error: "We couldn't load these choices." }, { status: 500 })
  return view(consent)
}

/** Withdrawing a source also clears what was generated from it (trigger in migration 0085). */
export async function POST(req: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  const db = await createServerSupabase()
  const { data: profile } = await db.from('user_profiles').select('id').eq('clerk_user_id', userId).maybeSingle()
  if (!profile) return NextResponse.json({ error: SAVE_FAILED }, { status: 500 })

  const column = parsed.data.source === 'checkIns' ? 'include_check_ins' : 'include_plans'
  const consent = consentFrom(await db.from('context_preferences')
    .upsert({ user_id: profile.id, [column]: parsed.data.include, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    .select(CONSENT_COLUMNS).single())
  if (!consent.available) return NextResponse.json({ error: SAVE_FAILED }, { status: 500 })
  return view(consent)
}
