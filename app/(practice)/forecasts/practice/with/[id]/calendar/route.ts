import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { practiceCalendarFile } from '@/lib/practice/model'
import { uuidSchema } from '@/lib/practice/schema'
import { loadMemberSpace, practiceContext } from '@/lib/practice/service'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isPracticeEnabled()) return new NextResponse('Not found', { status: 404 })
  const { userId } = await auth()
  if (!userId) return new NextResponse('Sign in', { status: 401 })
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) return new NextResponse('Not found', { status: 404 })
  const c = await practiceContext()
  if (!c) return new NextResponse('Not found', { status: 404 })
  const loaded = await loadMemberSpace(c, id)
  if (!loaded.success) return new NextResponse('Not found', { status: 404 })
  const body = practiceCalendarFile(
    loaded.data.moments.map((m) => ({ id: m.id, occurs_on: m.occurs_on, title: m.title, body: m.body })),
    new Date(),
    loaded.data.space.title,
  )
  return new NextResponse(body, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `attachment; filename="practice-space.ics"`,
    },
  })
}
