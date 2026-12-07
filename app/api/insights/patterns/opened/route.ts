import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'

type OpenedResponse = { success: true; data: { opened: number } } | { success: false; error: string }

const bodySchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
})

export const dynamic = 'force-dynamic'

/**
 * Records that the member opened these patterns, so they stop showing as new
 * on every device. Stored by sky (type and key), which outlives the pattern
 * rows when they are rebuilt. RLS limits both the read and the write to the
 * member's own rows.
 */
export async function POST(req: Request): Promise<NextResponse<OpenedResponse>> {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })

  let ids: string[]
  try {
    ids = bodySchema.parse(await req.json()).ids
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid pattern ids' }, { status: 400 })
  }

  try {
    const supabase = await createServerSupabase()
    const { data: patterns, error: readError } = await supabase
      .from('user_pattern_insights')
      .select('user_id, pattern_type, pattern_key')
      .in('id', ids)
    if (readError) throw readError
    if (!patterns || patterns.length === 0) {
      return NextResponse.json({ success: true, data: { opened: 0 } })
    }

    const { error: writeError } = await supabase.from('user_pattern_opens').upsert(
      patterns.map((p) => ({ user_id: p.user_id, pattern_type: p.pattern_type, pattern_key: p.pattern_key })),
      { onConflict: 'user_id,pattern_type,pattern_key', ignoreDuplicates: true },
    )
    if (writeError) throw writeError

    return NextResponse.json({ success: true, data: { opened: patterns.length } })
  } catch (error) {
    console.error('[insights/patterns/opened] Failed:', error)
    return NextResponse.json({ success: false, error: 'Could not mark those patterns as seen' }, { status: 500 })
  }
}
