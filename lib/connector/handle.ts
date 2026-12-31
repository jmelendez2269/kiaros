import 'server-only'

import { z } from 'zod'
import { resolveConnectorIdentity } from './auth'
import { connectorCopy } from './copy'
import { aiConnectorEnabled } from './flag'
import { CONNECTOR_BODY_MAX, CONNECTOR_TITLE_MAX } from './limits'
import { wwwAuthenticate } from './oauth-metadata'
import {
  initializeResult,
  protocolHeaderAllowed,
  rpcError,
  rpcResult,
  toolsListResult,
  type JsonRpcRequest,
} from './protocol'
import { saveFromConnector } from './service'

const saveArgs = z.object({
  title: z.string().trim().max(CONNECTOR_TITLE_MAX).optional().nullable(),
  body: z.string().trim().min(1).max(CONNECTOR_BODY_MAX),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
})

export async function handleMcpMessage(req: Request, message: JsonRpcRequest): Promise<{
  status: number
  body: unknown | null
  headers?: Record<string, string>
}> {
  if (!aiConnectorEnabled()) {
    return { status: 404, body: { error: connectorCopy.errors.notAvailable } }
  }

  const method = message.method ?? ''
  const id = message.id ?? null
  const notification = message.id === undefined

  if (!protocolHeaderAllowed(req.headers.get('mcp-protocol-version'))) {
    return { status: 400, body: rpcError(id, -32600, 'Unsupported protocol version') }
  }

  const identity = await resolveConnectorIdentity(req)
  if (!identity) {
    return {
      status: 401,
      body: rpcError(id, -32001, connectorCopy.errors.auth),
      headers: {
        'WWW-Authenticate': wwwAuthenticate(new URL(req.url).origin),
      },
    }
  }

  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return { status: 202, body: null }
  }

  if (method === 'initialize') {
    const params = (message.params ?? {}) as { protocolVersion?: unknown }
    return { status: 200, body: rpcResult(id, initializeResult(params.protocolVersion)) }
  }
  if (method === 'ping') return { status: 200, body: rpcResult(id, {}) }
  if (method === 'tools/list') return { status: 200, body: rpcResult(id, toolsListResult()) }

  if (method === 'tools/call') {
    const params = (message.params ?? {}) as { name?: string; arguments?: unknown }
    if (params.name !== 'save_to_kairos') {
      return { status: 200, body: rpcError(id, -32601, 'Unknown tool') }
    }
    const parsed = saveArgs.safeParse(params.arguments ?? {})
    if (!parsed.success) {
      return {
        status: 200,
        body: rpcResult(id, {
          isError: true,
          content: [{ type: 'text', text: parsed.error.issues[0]?.message ?? connectorCopy.errors.size }],
        }),
      }
    }
    const saved = await saveFromConnector({
      clerkUserId: identity.clerkUserId,
      title: parsed.data.title,
      body: parsed.data.body,
      date: parsed.data.date,
    })
    if (!saved.ok) {
      return {
        status: saved.status === 401 ? 401 : 200,
        body: rpcResult(id, { isError: true, content: [{ type: 'text', text: saved.error }] }),
      }
    }
    return {
      status: 200,
      body: rpcResult(id, {
        content: [
          {
            type: 'text',
            text: 'Placed in the review inbox. The member still reviews it before anything is kept. Passed along by an AI, and possibly paraphrased.',
          },
        ],
      }),
    }
  }

  if (notification) return { status: 202, body: null }
  return { status: 200, body: rpcError(id, -32601, 'Method not found') }
}
