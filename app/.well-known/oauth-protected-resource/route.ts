import { NextResponse } from 'next/server'
import { aiConnectorEnabled } from '@/lib/connector/flag'
import { protectedResourceMetadata } from '@/lib/connector/oauth-metadata'

export async function GET(req: Request) {
  if (!aiConnectorEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const origin = new URL(req.url).origin
  const body = protectedResourceMetadata({
    origin,
    publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  })
  const res = NextResponse.json(body)
  res.headers.set('Access-Control-Allow-Origin', '*')
  return res
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    },
  })
}
