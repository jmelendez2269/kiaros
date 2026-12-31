import { NextResponse } from 'next/server'
import { isCalendarFeedEnabled } from '@/lib/calendar-feed/flag'
import { probeFeedForToken, renderFeedForToken } from '@/lib/calendar-feed/serve'

export const dynamic = 'force-dynamic'

const PRIVATE_HEADERS = {
  'Content-Type': 'text/calendar; charset=utf-8',
  'Cache-Control': 'private, max-age=300',
  'Content-Disposition': 'inline; filename="kairos.ics"',
}

export async function GET(_req: Request, context: { params: Promise<{ token: string }> }) {
  if (!isCalendarFeedEnabled()) return new NextResponse(null, { status: 404 })
  const { token } = await context.params
  const result = await renderFeedForToken(token)
  if (result.status !== 200) return new NextResponse(null, { status: 404 })
  return new NextResponse(result.body, { status: 200, headers: PRIVATE_HEADERS })
}

export async function HEAD(_req: Request, context: { params: Promise<{ token: string }> }) {
  if (!isCalendarFeedEnabled()) return new NextResponse(null, { status: 404 })
  const { token } = await context.params
  const result = await probeFeedForToken(token)
  if (result.status !== 200) return new NextResponse(null, { status: 404 })
  return new NextResponse(null, { status: 200, headers: PRIVATE_HEADERS })
}
