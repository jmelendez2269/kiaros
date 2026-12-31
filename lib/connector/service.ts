import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { createServerSupabase } from '@/lib/supabase/server'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { clip, isIsoDate } from '@/lib/history-import/dates'
import { dedupeKey } from '@/lib/history-import/dedupe'
import { historyImportEnabled } from '@/lib/history-import/flag'
import { aiConnectorEnabled } from './flag'
import { connectorCopy } from './copy'
import { CONNECTOR_BODY_MAX, CONNECTOR_CALLS_PER_HOUR, CONNECTOR_TITLE_MAX } from './limits'
import { mintPersonalToken } from './tokens'

type Loose = {
  from: (table: string) => ReturnType<Awaited<ReturnType<typeof createServerSupabase>>['from']>
}

async function memberDb(): Promise<Loose> {
  return (await createServerSupabase()) as unknown as Loose
}

function adminDb(): Loose {
  return createAdminSupabase() as unknown as Loose
}

export async function loadConnectorState(profileId: string): Promise<{
  enabled: boolean
  tokens: Array<{ id: string; token_prefix: string; created_at: string; revoked_at: string | null }>
}> {
  const db = await memberDb()
  const [{ data: settings }, { data: tokens }] = await Promise.all([
    db.from('ai_connector_settings').select('enabled').eq('user_id', profileId).maybeSingle(),
    db
      .from('ai_connector_tokens')
      .select('id, token_prefix, created_at, revoked_at')
      .eq('user_id', profileId)
      .order('created_at', { ascending: false }),
  ])
  return {
    enabled: Boolean((settings as { enabled?: boolean } | null)?.enabled),
    tokens: ((tokens ?? []) as Array<{ id: string; token_prefix: string; created_at: string; revoked_at: string | null }>).map(
      (row) => ({
        id: row.id,
        token_prefix: row.token_prefix,
        created_at: row.created_at,
        revoked_at: row.revoked_at,
      }),
    ),
  }
}

export async function setConnectorEnabled(profileId: string, enabled: boolean): Promise<{ error?: string }> {
  const db = await memberDb()
  const { error } = await db.from('ai_connector_settings').upsert(
    { user_id: profileId, enabled, updated_at: new Date().toISOString() },
    { onConflict: 'user_id' },
  )
  if (error) return { error: connectorCopy.errors.save }
  return {}
}

export async function createPersonalToken(profileId: string): Promise<{ token?: string; error?: string }> {
  const db = await memberDb()
  const minted = mintPersonalToken()
  const { error } = await db.from('ai_connector_tokens').insert({
    user_id: profileId,
    token_hash: minted.hash,
    token_prefix: minted.prefix,
  })
  if (error) return { error: connectorCopy.errors.save }
  return { token: minted.token }
}

export async function revokePersonalToken(profileId: string, id: string): Promise<{ error?: string }> {
  const db = await memberDb()
  const { error } = await db
    .from('ai_connector_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', profileId)
  if (error) return { error: connectorCopy.errors.save }
  return {}
}

export async function saveFromConnector(params: {
  clerkUserId: string
  title?: string | null
  body: string
  date?: string | null
}): Promise<{ ok: true; id: string } | { ok: false; status: number; error: string }> {
  if (!aiConnectorEnabled() || !historyImportEnabled()) {
    return { ok: false, status: 404, error: connectorCopy.errors.notAvailable }
  }
  const accessError = await requireActivePlannerAccess(params.clerkUserId)
  if (accessError) return { ok: false, status: 403, error: connectorCopy.errors.planner }

  const admin = adminDb()
  const { data: profile } = await admin
    .from('user_profiles')
    .select('id')
    .eq('clerk_user_id', params.clerkUserId)
    .maybeSingle()
  if (!profile) return { ok: false, status: 404, error: connectorCopy.errors.save }
  const profileId = (profile as { id: string }).id

  const { data: settings } = await admin
    .from('ai_connector_settings')
    .select('enabled')
    .eq('user_id', profileId)
    .maybeSingle()
  if (!(settings as { enabled?: boolean } | null)?.enabled) {
    return { ok: false, status: 403, error: connectorCopy.errors.off }
  }

  const body = clip(params.body, CONNECTOR_BODY_MAX)
  if (!body) return { ok: false, status: 400, error: connectorCopy.errors.size }
  if (params.body.trim().length > CONNECTOR_BODY_MAX) {
    return { ok: false, status: 400, error: connectorCopy.errors.size }
  }
  const title = params.title ? clip(params.title, CONNECTOR_TITLE_MAX) : 'Passed along by an AI'
  const date = params.date && isIsoDate(params.date) ? params.date : new Date().toISOString().slice(0, 10)

  const windowStart = new Date()
  windowStart.setUTCMinutes(0, 0, 0)
  const windowIso = windowStart.toISOString()
  const { data: rate } = await admin
    .from('ai_connector_rate')
    .select('id, call_count')
    .eq('user_id', profileId)
    .eq('window_start', windowIso)
    .maybeSingle()
  const count = (rate as { call_count?: number } | null)?.call_count ?? 0
  if (count >= CONNECTOR_CALLS_PER_HOUR) {
    return { ok: false, status: 429, error: connectorCopy.errors.rate }
  }
  if (rate) {
    await admin
      .from('ai_connector_rate')
      .update({ call_count: count + 1 })
      .eq('id', (rate as { id: string }).id)
      .eq('user_id', profileId)
  } else {
    await admin.from('ai_connector_rate').insert({ user_id: profileId, window_start: windowIso, call_count: 1 })
  }

  const labeled = `${connectorCopy.passedAlong}\n\n${body}`
  const key = dedupeKey({ source: 'connector', date, title, body: labeled })
  const { data: row, error } = await admin
    .from('history_inbox_items')
    .insert({
      user_id: profileId,
      title,
      body: labeled.slice(0, 12_000),
      original_date: date,
      source: 'connector',
      author_kind: 'ai',
      status: 'pending',
      dedupe_key: key,
      include_in_insights: false,
      include_in_stelloquy: false,
    })
    .select('id')
    .single()
  if (error || !row) return { ok: false, status: 400, error: connectorCopy.errors.save }
  return { ok: true, id: (row as { id: string }).id }
}
