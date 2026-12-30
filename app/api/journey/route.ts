import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { isJourneyData, isJourneyKey, journeyFits, mergeNotices, NOTICES_KEY, readNotices, trimNotices } from '@/lib/journey/progress'
import { clearJourney, loadJourney, saveJourney } from '@/lib/journey/progress-store'

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status })

async function member(): Promise<string | NextResponse> {
  const { userId } = await auth()
  if (!userId) return fail('Please sign in again.', 401)
  const profile = await getAppProfile(userId)
  return profile.status === 'ok' ? profile.profile.id : fail('Your progress is kept on this device for now.', 503)
}

/** Keep a journey draft, or merge dismissed notices, on the member's account. */
export async function PUT(req: Request) {
  const id = await member()
  if (typeof id !== 'string') return id
  const body: unknown = await req.json().catch(() => null)
  if (!isJourneyData(body) || !isJourneyKey(body.journey) || !isJourneyData(body.data)) return fail('Invalid request', 400)
  let data = body.data
  if (body.journey === NOTICES_KEY) {
    const current = await loadJourney(id, NOTICES_KEY)
    data = trimNotices(mergeNotices(readNotices(current.record?.data), readNotices(data)))
  }
  if (!journeyFits(data)) return fail('That is too long to keep as a draft.', 413)
  const result = await saveJourney(id, body.journey, data)
  return NextResponse.json(result, { status: result.success ? 200 : 503 })
}

export async function DELETE(req: Request) {
  const id = await member()
  if (typeof id !== 'string') return id
  const journey = new URL(req.url).searchParams.get('journey')
  if (!isJourneyKey(journey)) return fail('Invalid request', 400)
  const result = await clearJourney(id, journey)
  return NextResponse.json(result, { status: result.success ? 200 : 503 })
}
