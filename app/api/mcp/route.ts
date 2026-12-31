import { NextResponse } from 'next/server'
import { aiConnectorEnabled } from '@/lib/connector/flag'
import { handleMcpMessage } from '@/lib/connector/handle'
import type { JsonRpcRequest } from '@/lib/connector/protocol'
import { connectorCopy } from '@/lib/connector/copy'

export const runtime = 'nodejs'

function cors(res: NextResponse): NextResponse {
  res.headers.set('Access-Control-Allow-Origin', '*')
  res.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, MCP-Protocol-Version')
  res.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
  return res
}

export async function OPTIONS() {
  return cors(new NextResponse(null, { status: 204 }))
}

export async function GET() {
  if (!aiConnectorEnabled()) return NextResponse.json({ error: connectorCopy.errors.notAvailable }, { status: 404 })
  return cors(NextResponse.json({ error: 'Use POST with JSON-RPC.' }, { status: 405 }))
}

export async function POST(req: Request) {
  if (!aiConnectorEnabled()) {
    return cors(NextResponse.json({ error: connectorCopy.errors.notAvailable }, { status: 404 }))
  }
  const payload = (await req.json().catch(() => null)) as JsonRpcRequest | JsonRpcRequest[] | null
  if (!payload) return cors(NextResponse.json({ error: 'Expected JSON-RPC.' }, { status: 400 }))

  if (Array.isArray(payload)) {
    const results = []
    for (const message of payload) {
      const handled = await handleMcpMessage(req, message)
      if (handled.body) results.push(handled.body)
    }
    return cors(NextResponse.json(results))
  }

  const handled = await handleMcpMessage(req, payload)
  if (handled.body === null) return cors(new NextResponse(null, { status: handled.status }))
  const res = NextResponse.json(handled.body, { status: handled.status })
  if (handled.headers) {
    for (const [key, value] of Object.entries(handled.headers)) res.headers.set(key, value)
  }
  return cors(res)
}
