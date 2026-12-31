import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { aiConnectorEnabled } from './flag'
import { hashToken, mintPersonalToken, looksLikePersonalToken } from './tokens'
import { initializeResult, negotiateProtocolVersion, protocolHeaderAllowed, toolsListResult, SAVE_TOOL } from './protocol'
import { clerkAuthorizationServer, protectedResourceMetadata, wwwAuthenticate } from './oauth-metadata'
import { connectorCopy, connectorFallbackPrompt } from './copy'

test('connector stays off unless the flag is set', () => {
  assert.equal(aiConnectorEnabled(undefined), false)
  assert.equal(aiConnectorEnabled('true'), true)
})

test('personal tokens are hashed and prefixed', () => {
  const minted = mintPersonalToken()
  assert.equal(looksLikePersonalToken(minted.token), true)
  assert.equal(minted.hash, hashToken(minted.token))
  assert.equal(minted.hash.length, 64)
  assert.notEqual(minted.hash, minted.token)
})

test('protocol advertises one send-only tool', () => {
  const init = initializeResult()
  assert.equal(init.capabilities.tools.listChanged, false)
  const tools = toolsListResult().tools
  assert.equal(tools.length, 1)
  assert.equal(tools[0]?.name, 'save_to_kairos')
  assert.equal(SAVE_TOOL.name, 'save_to_kairos')
})

test('protected resource metadata names the MCP endpoint', () => {
  const meta = protectedResourceMetadata({ origin: 'https://example.test', publishableKey: undefined })
  assert.equal(meta.resource, 'https://example.test/api/mcp')
  assert.equal(clerkAuthorizationServer(undefined), null)
  assert.match(wwwAuthenticate('https://example.test'), /https:\/\/example\.test\/\.well-known\/oauth-protected-resource\/api\/mcp/)
})

test('protocol negotiation echoes a supported version', () => {
  assert.equal(negotiateProtocolVersion('2025-03-26'), '2025-03-26')
  assert.equal(negotiateProtocolVersion('1999-01-01'), '2025-11-25')
  assert.equal(protocolHeaderAllowed(null), true)
  assert.equal(protocolHeaderAllowed('2025-06-18'), true)
  assert.equal(protocolHeaderAllowed('nope'), false)
  assert.equal(initializeResult('2025-06-18').protocolVersion, '2025-06-18')
})

test('copy avoids banned dashes and ampersands', () => {
  const blob = JSON.stringify(connectorCopy) + connectorFallbackPrompt('https://example.test')
  assert.equal(blob.includes('\u2014'), false)
  assert.equal(blob.includes('\u2013'), false)
  assert.equal(blob.includes('&'), false)
})

test('0088 keeps connector rows private and hides token hashes', async () => {
  const db = new PGlite()
  const A = '00000000-0000-0000-0000-00000000000a'
  const B = '00000000-0000-0000-0000-00000000000b'
  const one = async (q: string) => Object.values((await db.query<Record<string, unknown>>(q)).rows[0] ?? {})[0]
  const as = (w: string) => db.exec(`reset role; set role authenticated; set test.member='${w}'`)
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
      create function app_current_clerk_user_id() returns text language sql as $$select current_setting('test.member', true)$$;
      create table user_profiles(id uuid primary key, clerk_user_id text);
      insert into user_profiles values ('${A}','a'),('${B}','b'); grant select on user_profiles to authenticated;`)
    const sql = readFileSync('supabase/migrations/0088_ai_connector.sql', 'utf8')
    await db.exec(sql)
    await db.exec(sql)
    await as('a')
    await db.exec(`insert into ai_connector_settings(user_id, enabled) values ('${A}', true)`)
    await assert.rejects(db.exec(`insert into ai_connector_settings(user_id, enabled) values ('${B}', true)`))
    const hash = 'a'.repeat(64)
    await db.exec(`insert into ai_connector_tokens(user_id, token_hash, token_prefix) values ('${A}', '${hash}', 'kairos_abcd')`)
    assert.equal(await one('select token_prefix from ai_connector_tokens'), 'kairos_abcd')
    await assert.rejects(db.query('select token_hash from ai_connector_tokens'))
    await as('b')
    assert.equal(await one('select count(*)::int from ai_connector_settings'), 0)
    assert.equal(await one('select count(*)::int from ai_connector_tokens'), 0)
    await as('a')
    await assert.rejects(db.exec(`insert into ai_connector_rate(user_id, window_start, call_count) values ('${A}', now(), 1)`))
    await assert.rejects(db.query(`select claim_ai_connector_call('${A}'::uuid, 20)`))
    await db.exec('reset role; set role service_role')
    assert.equal(await one(`select claim_ai_connector_call('${A}'::uuid, 2)`), 1)
    assert.equal(await one(`select claim_ai_connector_call('${A}'::uuid, 2)`), 2)
    assert.equal(await one(`select claim_ai_connector_call('${A}'::uuid, 2)`), -1)
  } finally {
    await db.close()
  }
})
