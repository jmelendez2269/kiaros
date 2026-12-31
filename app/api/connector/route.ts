import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { aiConnectorEnabled } from '@/lib/connector/flag'
import { connectorCopy } from '@/lib/connector/copy'
import {
  createPersonalToken,
  loadConnectorState,
  revokePersonalToken,
  setConnectorEnabled,
} from '@/lib/connector/service'
import { createServerSupabase } from '@/lib/supabase/server'

async function guard(write: boolean) {
  if (!aiConnectorEnabled()) {
    return { ok: false as const, response: NextResponse.json({ error: connectorCopy.errors.notAvailable }, { status: 404 }) }
  }
  const { userId } = await auth()
  if (!userId) return { ok: false as const, response: NextResponse.json({ error: 'Sign in again.' }, { status: 401 }) }
  if (write) {
    const accessError = await requireActivePlannerAccess(userId)
    if (accessError) return { ok: false as const, response: accessError }
  }
  const supabase = await createServerSupabase()
  const { data: profile } = await supabase.from('user_profiles').select('id').maybeSingle()
  if (!profile) return { ok: false as const, response: NextResponse.json({ error: 'Could not find your profile.' }, { status: 404 }) }
  return { ok: true as const, profileId: profile.id as string }
}

export async function GET() {
  const g = await guard(false)
  if (!g.ok) return g.response
  const state = await loadConnectorState(g.profileId)
  return NextResponse.json(state)
}

const postSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('enable'), enabled: z.boolean() }),
  z.object({ op: z.literal('mint') }),
  z.object({ op: z.literal('revoke'), id: z.string().uuid() }),
])

export async function POST(req: Request) {
  const g = await guard(true)
  if (!g.ok) return g.response
  let payload: z.infer<typeof postSchema>
  try {
    payload = postSchema.parse(await req.json())
  } catch {
    return NextResponse.json({ error: connectorCopy.errors.save }, { status: 400 })
  }
  if (payload.op === 'enable') {
    const result = await setConnectorEnabled(g.profileId, payload.enabled)
    if (result.error) return NextResponse.json({ error: result.error }, { status: 400 })
    return NextResponse.json({ enabled: payload.enabled })
  }
  if (payload.op === 'mint') {
    const result = await createPersonalToken(g.profileId)
    if (result.error || !result.token) return NextResponse.json({ error: result.error ?? connectorCopy.errors.save }, { status: 400 })
    return NextResponse.json({ token: result.token })
  }
  const result = await revokePersonalToken(g.profileId, payload.id)
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ ok: true })
}
