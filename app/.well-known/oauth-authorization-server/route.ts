import { NextResponse } from 'next/server'
import { aiConnectorEnabled } from '@/lib/connector/flag'
import { clerkAuthorizationServer } from '@/lib/connector/oauth-metadata'

export async function GET() {
  if (!aiConnectorEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const issuer = clerkAuthorizationServer(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)
  if (!issuer) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const upstream = await fetch(`${issuer}/.well-known/oauth-authorization-server`, { cache: 'no-store' }).catch(() => null)
  if (!upstream?.ok) return NextResponse.json({ error: 'Not found' }, { status: 502 })
  const body = await upstream.json()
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
