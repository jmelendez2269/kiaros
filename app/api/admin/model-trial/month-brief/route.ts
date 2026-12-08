import { currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { compareMonthBriefs } from '@/lib/ai/month-brief-generator'
import { isOpenAiConfigured } from '@/lib/ai/models'
import { getUserProfileId } from '@/lib/ai/usage'

export const maxDuration = 90

/**
 * Model trial: write the signed-in admin's own month brief with Claude and
 * with OpenAI, side by side. Reads only the admin's own data; saves nothing.
 */
export async function POST(req: Request) {
  const user = await currentUser()
  if (!user || user.publicMetadata?.isAdmin !== true) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (!isOpenAiConfigured()) {
    return NextResponse.json({ error: 'OPENAI_API_KEY is not set.' }, { status: 400 })
  }

  const body = (await req.json().catch(() => ({}))) as { year?: number; month?: number }
  const year = Number(body.year)
  const month = Number(body.month)
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return NextResponse.json({ error: 'Pick a year and a month.' }, { status: 400 })
  }

  const profileId = await getUserProfileId(user.id)
  if (!profileId) {
    return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  }

  try {
    const results = await compareMonthBriefs({ userProfileId: profileId, planYear: year, month })
    return NextResponse.json({ results })
  } catch (error) {
    console.error('[model-trial] Month brief comparison failed:', error)
    const message = error instanceof Error ? error.message : 'Comparison failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
