import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { practiceCalendarFile } from '@/lib/practice/model'
import { codeSchema } from '@/lib/practice/schema'
import { loadGuideByCode, practiceContext } from '@/lib/practice/service'

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!isPracticeEnabled()) return new NextResponse('Not found', { status: 404 })
  const { userId } = await auth()
  if (!userId) return new NextResponse('Sign in', { status: 401 })
  const { code } = await params
  if (!codeSchema.safeParse(code).success) return new NextResponse('Not found', { status: 404 })
  const c = await practiceContext()
  if (!c) return new NextResponse('Not found', { status: 404 })
  const loaded = await loadGuideByCode(c, code)
  if (!loaded.success) return new NextResponse('Not found', { status: 404 })
  const body = practiceCalendarFile(loaded.data.entries, new Date(), loaded.data.guide.title)
  return new NextResponse(body, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `attachment; filename="practice-guide.ics"`,
    },
  })
}
