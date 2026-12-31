import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { isCalendarFeedEnabled } from '@/lib/calendar-feed/flag'
import { feedContext } from '@/lib/calendar-feed/service'
import { renderReminderFileForProfile } from '@/lib/calendar-feed/serve'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!isCalendarFeedEnabled()) return new NextResponse(null, { status: 404 })
  const { userId } = await auth()
  if (!userId) return new NextResponse(null, { status: 401 })
  const c = await feedContext()
  if (!c) return new NextResponse(null, { status: 404 })

  const result = await renderReminderFileForProfile(c.userId)
  if (result.status === 409) {
    return NextResponse.json({ error: result.error }, { status: 409 })
  }
  if (result.status !== 200) return new NextResponse(null, { status: 404 })

  return new NextResponse(result.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `attachment; filename="${result.filename}"`,
    },
  })
}
