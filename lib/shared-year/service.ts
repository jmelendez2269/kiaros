import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { createServerSupabase } from '@/lib/supabase/server'
import { resolveUserAccess, loadOrderSubscriptionMap, extractStripeOrderIds, type ProductEntitlementRecord } from '@/lib/commerce/entitlements'
import type { NatalChart } from '@/types/blueprint'
import {
  INVITE_TTL_DAYS,
  MAX_INTENTION,
  MAX_NOTE_BODY,
  MAX_NOTE_TITLE,
  MAX_WINDOW_DAYS,
  type JournalPick,
  type OpenInviteView,
  type Purpose,
  type Relationship,
  type SharedSpaceView,
  type SharedWindow,
} from './model'
import { chartConnections, findSharedWindows, yearTransits, type BirthBits } from './sky'
import { hashInviteToken, inviteTokenLooksValid, newInviteToken } from './token'

type Result<T> = { success: true; data: T } | { success: false; error: string }

const fail = (what: string, code?: string): { success: false; error: string } => {
  console.error(`[shared-year] ${what}`, code)
  return { success: false, error: 'Something went wrong. Please try again.' }
}

const RPC_MESSAGES = [
  'Sign in to invite someone.',
  'Choose partner, friend or cofounder.',
  'A calculated chart is needed before you can invite someone.',
  'You can keep 3 open invites at a time. Revoke one to make another.',
  'You can keep 4 shared years open at a time.',
  'Sign in to revoke this invite.',
  'That invite is no longer here.',
  'That invite has already been used.',
  'Sign in to join this shared year.',
  'This invite is no longer open.',
  'This invite is for someone else.',
  'A calculated chart is needed to join this shared year.',
  'You already have as many shared years as this space allows.',
  'Sign in to leave this shared year.',
  'This shared year is no longer open.',
  'Write a short intention for this space.',
  'A shared year holds two people.',
]

function rpcError(what: string, message?: string): { success: false; error: string } {
  const known = RPC_MESSAGES.find((line) => message?.includes(line))
  if (known) return { success: false, error: known }
  return fail(what, message)
}

async function userRpc<T>(name: string, args: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc(name, args)
  if (error) return { data: null, error: error.message }
  return { data: (data as T | null) ?? null, error: null }
}

interface ProfileRow {
  id: string
  clerk_user_id: string
  display_name: string | null
  birth_date: string | null
  birth_time: string | null
  birth_time_unknown: boolean | null
  birth_city: string | null
  birth_lat: number | null
  birth_lng: number | null
  birth_tz: string | null
  natal_chart: NatalChart | null
  onboarding_completed_at: string | null
  plan_year: number | null
}

const PROFILE_COLS = 'id, clerk_user_id, display_name, birth_date, birth_time, birth_time_unknown, birth_city, birth_lat, birth_lng, birth_tz, natal_chart, onboarding_completed_at, plan_year'

function personName(profile: Pick<ProfileRow, 'display_name'>): string {
  const name = profile.display_name?.trim()
  return name && name.length > 0 ? name.slice(0, 60) : 'A member'
}

function isChart(value: unknown): value is NatalChart {
  if (!value || typeof value !== 'object') return false
  const chart = value as Partial<NatalChart>
  return typeof chart.sun?.longitude === 'number' && typeof chart.moon?.longitude === 'number'
}

function birthBits(profile: ProfileRow): BirthBits | null {
  if (!profile.birth_date || profile.birth_lat == null || profile.birth_lng == null || !profile.birth_tz) return null
  const timeUnknown = Boolean(profile.birth_time_unknown) || !profile.birth_time
  return {
    displayName: personName(profile),
    date: profile.birth_date.slice(0, 10),
    time: timeUnknown ? null : profile.birth_time,
    timeUnknown,
    city: profile.birth_city?.trim() || 'Unspecified',
    timezone: profile.birth_tz,
    latitude: profile.birth_lat,
    longitude: profile.birth_lng,
  }
}

export async function loadProfileByClerk(clerkUserId: string): Promise<ProfileRow | null> {
  const admin = createAdminSupabase()
  const { data, error } = await admin.from('user_profiles').select(PROFILE_COLS).eq('clerk_user_id', clerkUserId).maybeSingle()
  if (error || !data) return null
  return data as ProfileRow
}

export async function hasActivePlan(profileId: string): Promise<boolean> {
  const admin = createAdminSupabase()
  const { data } = await admin
    .from('product_entitlements')
    .select('id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan')
    .eq('user_id', profileId)
    .neq('status', 'revoked')
  const entitlements = (data ?? []) as ProductEntitlementRecord[]
  const orderIds = extractStripeOrderIds(entitlements)
  const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profileId })
  return resolveUserAccess(entitlements, undefined, undefined, subscriptionMap).hasPlannerAccess
}

async function loadProfile(id: string): Promise<ProfileRow | null> {
  const admin = createAdminSupabase()
  const { data } = await admin.from('user_profiles').select(PROFILE_COLS).eq('id', id).maybeSingle()
  return (data as ProfileRow | null) ?? null
}

async function activeMemberships(profileId: string) {
  const admin = createAdminSupabase()
  const { data, error } = await admin
    .from('shared_year_members')
    .select('id, space_id, user_id, left_at')
    .eq('user_id', profileId)
    .is('left_at', null)
  if (error) return { error, rows: [] as Array<{ id: string; space_id: string; user_id: string; left_at: string | null }> }
  return { error: null, rows: data ?? [] }
}

async function spaceIfMember(profileId: string, spaceId: string) {
  const admin = createAdminSupabase()
  const { data: member } = await admin
    .from('shared_year_members')
    .select('id, space_id, user_id, left_at')
    .eq('space_id', spaceId)
    .eq('user_id', profileId)
    .is('left_at', null)
    .maybeSingle()
  if (!member) return null
  const { data: space } = await admin
    .from('shared_year_spaces')
    .select('id, user_id, relationship, plan_year, status, ended_at')
    .eq('id', spaceId)
    .maybeSingle()
  if (!space || space.status !== 'active' || space.ended_at) return null
  return space as { id: string; user_id: string; relationship: Relationship; plan_year: number; status: string; ended_at: string | null }
}

export async function listHome(profile: ProfileRow): Promise<Result<{
  spaces: Array<{ id: string; relationship: Relationship; planYear: number; otherName: string }>
  invites: OpenInviteView[]
  canInvite: boolean
  hasChart: boolean
}>> {
  const admin = createAdminSupabase()
  const memberships = await activeMemberships(profile.id)
  if (memberships.error) return fail('members', memberships.error.code)

  const spaces: Array<{ id: string; relationship: Relationship; planYear: number; otherName: string }> = []
  for (const membership of memberships.rows) {
    const { data: space } = await admin
      .from('shared_year_spaces')
      .select('id, relationship, plan_year, status, ended_at')
      .eq('id', membership.space_id)
      .maybeSingle()
    if (!space || space.status !== 'active' || space.ended_at) continue
    const { data: others } = await admin
      .from('shared_year_members')
      .select('user_id, left_at')
      .eq('space_id', space.id)
      .is('left_at', null)
    const otherId = (others ?? []).map((row) => row.user_id).find((id) => id !== profile.id)
    const other = otherId ? await loadProfile(otherId) : null
    spaces.push({
      id: space.id,
      relationship: space.relationship as Relationship,
      planYear: space.plan_year,
      otherName: other ? personName(other) : 'The other person',
    })
  }

  const { data: inviteRows, error: inviteError } = await admin
    .from('shared_year_invites')
    .select('id, relationship, expires_at, accepted_at, revoked_at')
    .eq('user_id', profile.id)
    .is('accepted_at', null)
    .is('revoked_at', null)
  if (inviteError) return fail('invites', inviteError.code)
  const now = Date.now()
  const invites = (inviteRows ?? [])
    .filter((row) => Date.parse(row.expires_at) > now)
    .map((row) => ({ id: row.id, relationship: row.relationship as Relationship, expiresAt: row.expires_at }))

  return {
    success: true,
    data: {
      spaces,
      invites,
      canInvite: await hasActivePlan(profile.id),
      hasChart: isChart(profile.natal_chart),
    },
  }
}

export async function createInvite(profile: ProfileRow, relationship: Relationship): Promise<Result<{ token: string; expiresAt: string }>> {
  if (!(await hasActivePlan(profile.id))) {
    return { success: false, error: 'An active plan is needed to invite someone into a shared year.' }
  }
  if (!isChart(profile.natal_chart)) {
    return { success: false, error: 'A calculated chart is needed before you can invite someone.' }
  }

  const planYear = profile.plan_year ?? new Date().getUTCFullYear()
  const token = newInviteToken()
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000).toISOString()
  const created = await userRpc<string>('shared_year_create_invite', {
    p_relationship: relationship,
    p_plan_year: planYear,
    p_token_hash: hashInviteToken(token),
    p_expires_at: expiresAt,
  })
  if (created.error || !created.data) return rpcError('invite', created.error ?? undefined)
  return { success: true, data: { token, expiresAt } }
}

export async function revokeInvite(profile: ProfileRow, inviteId: string): Promise<Result<null>> {
  if (!profile.id) return { success: false, error: 'That invite is no longer here.' }
  const revoked = await userRpc<null>('shared_year_revoke_invite', { p_invite: inviteId })
  if (revoked.error) return rpcError('revoke', revoked.error)
  return { success: true, data: null }
}

export async function previewInvite(token: string): Promise<Result<{
  relationship: Relationship
  expiresAt: string
  inviterName: string
  open: boolean
}>> {
  if (!inviteTokenLooksValid(token)) return { success: false, error: 'This invite link is not valid.' }
  const admin = createAdminSupabase()
  const { data: invite, error } = await admin
    .from('shared_year_invites')
    .select('relationship, expires_at, accepted_at, revoked_at, user_id, space_id')
    .eq('token_hash', hashInviteToken(token))
    .maybeSingle()
  if (error) return fail('preview', error.code)
  if (!invite) return { success: false, error: 'This invite is no longer open.' }
  const { data: space } = await admin.from('shared_year_spaces').select('status, ended_at').eq('id', invite.space_id).maybeSingle()
  const inviter = await loadProfile(invite.user_id)
  const open = !invite.accepted_at && !invite.revoked_at && Date.parse(invite.expires_at) > Date.now() && space?.status === 'open' && !space.ended_at
  return {
    success: true,
    data: {
      relationship: invite.relationship as Relationship,
      expiresAt: invite.expires_at,
      inviterName: inviter ? personName(inviter) : 'A member',
      open: Boolean(open),
    },
  }
}

export async function acceptInvite(profile: ProfileRow, token: string): Promise<Result<{ spaceId: string; onboardingComplete: boolean }>> {
  if (!inviteTokenLooksValid(token)) return { success: false, error: 'This invite link is not valid.' }
  if (!isChart(profile.natal_chart)) {
    return { success: false, error: 'A calculated chart is needed to join. Add your birth details, then return to this invite.' }
  }
  const accepted = await userRpc<string>('shared_year_accept_invite', { p_token_hash: hashInviteToken(token) })
  if (accepted.error || !accepted.data) return rpcError('accept', accepted.error ?? undefined)
  return { success: true, data: { spaceId: accepted.data, onboardingComplete: Boolean(profile.onboarding_completed_at) } }
}

export async function loadSpace(profile: ProfileRow, spaceId: string): Promise<Result<SharedSpaceView>> {
  const space = await spaceIfMember(profile.id, spaceId)
  if (!space) return { success: false, error: 'This shared year is no longer open.' }
  const admin = createAdminSupabase()
  const { data: members } = await admin
    .from('shared_year_members')
    .select('user_id, left_at')
    .eq('space_id', spaceId)
    .is('left_at', null)
  const ids = (members ?? []).map((row) => row.user_id)
  if (ids.length !== 2) return { success: false, error: 'This shared year is no longer open.' }
  const otherId = ids.find((id) => id !== profile.id)
  const me = profile
  const other = otherId ? await loadProfile(otherId) : null
  if (!other || !isChart(me.natal_chart) || !isChart(other.natal_chart)) {
    return { success: false, error: 'Both charts are needed to show this shared year.' }
  }

  const otherName = personName(other)
  const myName = personName(me)
  const myBirth = birthBits(me)
  const theirBirth = birthBits(other)
  const connections = myBirth && theirBirth
    ? chartConnections(myBirth, theirBirth, space.relationship, true, otherName)
    : { connections: [], note: 'Connections need both charts\' birth details on file. The year overlay still uses each calculated chart.' }

  const [{ data: intentionRows }, { data: noteRows }] = await Promise.all([
    admin.from('shared_year_intentions').select('id, user_id, body').eq('space_id', spaceId).order('created_at'),
    admin.from('shared_year_journal_notes').select('id, user_id, entry_date, title, body, withdrawn_at').eq('space_id', spaceId).is('withdrawn_at', null).order('created_at'),
  ])

  return {
    success: true,
    data: {
      id: space.id,
      relationship: space.relationship,
      planYear: space.plan_year,
      otherName,
      people: [
        { name: myName, mine: true, transits: yearTransits(me.natal_chart, space.plan_year, true, otherName) },
        { name: otherName, mine: false, transits: yearTransits(other.natal_chart, space.plan_year, false, otherName) },
      ],
      connections: connections.connections,
      connectionNote: connections.note,
      intentions: (intentionRows ?? []).map((row) => ({ id: row.id, userId: row.user_id, body: row.body, mine: row.user_id === profile.id })),
      notes: (noteRows ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id,
        entryDate: row.entry_date,
        title: row.title,
        body: row.body,
        mine: row.user_id === profile.id,
      })),
    },
  }
}

export async function findWindows(profile: ProfileRow, spaceId: string, purpose: Purpose, from: string, to: string): Promise<Result<SharedWindow[]>> {
  if (from > to) return { success: false, error: 'Choose a range that ends on or after the start date.' }
  const span = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1
  if (span > MAX_WINDOW_DAYS) return { success: false, error: `Choose a range of ${MAX_WINDOW_DAYS} days or fewer.` }
  const space = await spaceIfMember(profile.id, spaceId)
  if (!space) return { success: false, error: 'This shared year is no longer open.' }
  const admin = createAdminSupabase()
  const { data: members } = await admin.from('shared_year_members').select('user_id').eq('space_id', spaceId).is('left_at', null)
  const otherId = (members ?? []).map((row) => row.user_id).find((id) => id !== profile.id)
  const other = otherId ? await loadProfile(otherId) : null
  if (!other || !isChart(profile.natal_chart) || !isChart(other.natal_chart)) {
    return { success: false, error: 'Both charts are needed to look for windows.' }
  }
  return {
    success: true,
    data: findSharedWindows({
      chartA: profile.natal_chart,
      chartB: other.natal_chart,
      nameA: personName(profile),
      nameB: personName(other),
      purpose,
      from,
      to,
    }),
  }
}

export async function saveIntention(profile: ProfileRow, spaceId: string, body: string): Promise<Result<null>> {
  const text = body.trim()
  if (text.length < 1 || text.length > MAX_INTENTION) return { success: false, error: 'Write a short intention for this space.' }
  if (!(await spaceIfMember(profile.id, spaceId))) return { success: false, error: 'This shared year is no longer open.' }
  const saved = await userRpc<string>('shared_year_add_intention', { p_space: spaceId, p_body: text })
  if (saved.error || !saved.data) return rpcError('intention', saved.error ?? undefined)
  return { success: true, data: null }
}

export async function listJournalPicks(profile: ProfileRow): Promise<JournalPick[]> {
  const admin = createAdminSupabase()
  const { data } = await admin
    .from('journal_entries')
    .select('id, entry_date, title')
    .eq('user_id', profile.id)
    .order('entry_date', { ascending: false })
    .limit(20)
  return (data ?? []).map((row) => ({ id: row.id, entryDate: row.entry_date, title: row.title }))
}

export async function shareJournalNote(profile: ProfileRow, spaceId: string, entryId: string): Promise<Result<null>> {
  if (!(await spaceIfMember(profile.id, spaceId))) return { success: false, error: 'This shared year is no longer open.' }
  const admin = createAdminSupabase()
  const { data: entry } = await admin
    .from('journal_entries')
    .select('id, user_id, entry_date, title, body')
    .eq('id', entryId)
    .maybeSingle()
  if (!entry || entry.user_id !== profile.id) return { success: false, error: 'Choose one of your own journal entries.' }
  const body = String(entry.body ?? '').trim().slice(0, MAX_NOTE_BODY)
  if (!body) return { success: false, error: 'That entry has no words to share.' }
  const title = entry.title ? String(entry.title).trim().slice(0, MAX_NOTE_TITLE) : null
  const { error } = await admin.from('shared_year_journal_notes').insert({
    user_id: profile.id,
    space_id: spaceId,
    source_entry_id: entry.id,
    entry_date: entry.entry_date,
    title: title || null,
    body,
  })
  return error ? fail('note', error.code) : { success: true, data: null }
}

export async function withdrawJournalNote(profile: ProfileRow, noteId: string): Promise<Result<null>> {
  const admin = createAdminSupabase()
  const { data: note } = await admin.from('shared_year_journal_notes').select('id, user_id, space_id, withdrawn_at').eq('id', noteId).maybeSingle()
  if (!note || note.user_id !== profile.id) return { success: false, error: 'That note is no longer here.' }
  if (!(await spaceIfMember(profile.id, note.space_id))) return { success: false, error: 'This shared year is no longer open.' }
  const { error } = await admin.from('shared_year_journal_notes').update({ withdrawn_at: new Date().toISOString() }).eq('id', note.id)
  return error ? fail('withdraw', error.code) : { success: true, data: null }
}

export async function leaveSpace(profile: ProfileRow, spaceId: string): Promise<Result<null>> {
  if (!(await spaceIfMember(profile.id, spaceId))) return { success: false, error: 'This shared year is no longer open.' }
  const left = await userRpc<null>('shared_year_leave', { p_space: spaceId })
  if (left.error) return rpcError('leave', left.error)
  return { success: true, data: null }
}

export function profileHasChart(profile: ProfileRow): boolean {
  return isChart(profile.natal_chart)
}
