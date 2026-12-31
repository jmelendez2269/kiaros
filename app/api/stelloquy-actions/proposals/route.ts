import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { requireStelloquyActionAccess } from '@/lib/stelloquy-actions/access'
import { decideProposal } from '@/lib/stelloquy-actions/proposals'
import { proposalDecisionSchema } from '@/lib/stelloquy-actions/schemas'

export async function POST(req: Request) {
  const access = await requireStelloquyActionAccess()
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })

  try {
    const body = proposalDecisionSchema.parse(await req.json())
    const supabase = await createServerSupabase()
    const today = new Date().toISOString().slice(0, 10)
    const row = await decideProposal({
      db: supabase,
      userId: access.profileId,
      proposalId: body.proposalId,
      decision: body.decision,
      today,
    })
    return NextResponse.json({ id: row.id, status: row.status, result: row.result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The proposal could not be updated.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
