import { BRAND } from '@/lib/brand'
import { CONNECTOR_BODY_MAX, CONNECTOR_TITLE_MAX, MCP_PROTOCOL_VERSION } from './limits'

export type JsonRpcId = string | number | null

export type JsonRpcRequest = {
  jsonrpc?: string
  id?: JsonRpcId
  method?: string
  params?: unknown
}

export const SAVE_TOOL = {
  name: 'save_to_kairos',
  description: `Place a pending note in the member's ${BRAND.product} review inbox. The note is labeled as passed along by an AI and possibly paraphrased. This tool cannot read anything back.`,
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['body'],
    properties: {
      title: { type: 'string', maxLength: CONNECTOR_TITLE_MAX },
      body: { type: 'string', maxLength: CONNECTOR_BODY_MAX },
      date: { type: 'string', description: 'YYYY-MM-DD. Today is used when omitted.' },
    },
  },
} as const

export function rpcResult(id: JsonRpcId, result: unknown) {
  return { jsonrpc: '2.0', id, result }
}

export function rpcError(id: JsonRpcId, code: number, message: string) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

export function initializeResult() {
  return {
    protocolVersion: MCP_PROTOCOL_VERSION,
    capabilities: { tools: { listChanged: false } },
    serverInfo: { name: `${BRAND.product} connector`, version: '1.0.0' },
    instructions: `Send-only. Use save_to_kairos to place a note in the review inbox. ${BRAND.product} will not return journal or chart data.`,
  }
}

export function toolsListResult() {
  return { tools: [SAVE_TOOL] }
}
