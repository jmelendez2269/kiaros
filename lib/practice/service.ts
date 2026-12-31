import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { resolveTodayDateISO } from '@/lib/today/mock-today-date'
import {
  INVITE_DAYS,
  MAX_ENTRIES,
  MAX_GUIDES,
  MAX_MOMENTS,
  MAX_SPACES,
  type PracticeGuide,
  type PracticeGuideEntry,
  type PracticeInvite,
  type PracticeMoment,
  type PracticeNote,
  type PracticeProfile,
  type PracticeRecap,
  type PracticeSpace,
} from './model'
import { hashInviteToken, newInviteToken, newShareCode } from './tokens'

type Result<T> = { success: true; data: T } | { success: false; error: string }

const fail = (what: string, code?: string): { success: false; error: string } => {
  console.error(`[practice] ${what}`, code)
  return { success: false, error: 'Something went wrong. Please try again.' }
}

export async function practiceContext() {
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select('id, birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .maybeSingle()
  if (!profile) return null
  const { timeZone } = resolvePlannerLocation(profile)
  const now = new Date()
  return {
    db,
    userId: profile.id as string,
    timeZone,
    now,
    today: resolveTodayDateISO({ timeZone, now }),
  }
}

export type PracticeContext = NonNullable<Awaited<ReturnType<typeof practiceContext>>>

export async function loadPracticeProfile(c: PracticeContext): Promise<Result<PracticeProfile | null>> {
  const { data, error } = await c.db
    .from('practice_profiles')
    .select('id, user_id, display_name, approved_name, pending_name, bio, website_url, referral_code, status')
    .eq('user_id', c.userId)
    .maybeSingle()
  if (error) return fail('profile', error.code)
  return { success: true, data: (data as PracticeProfile | null) ?? null }
}

function approvedPractice(profile: PracticeProfile | null): string | null {
  if (!profile || profile.status !== 'approved' || !profile.approved_name) {
    return 'An approved practice is needed before this step.'
  }
  return null
}

export async function savePracticeProfile(
  c: PracticeContext,
  input: { displayName: string; bio: string; websiteUrl: string },
): Promise<Result<PracticeProfile>> {
  const existing = await loadPracticeProfile(c)
  if (!existing.success) return existing
  if (existing.data) {
    if (existing.data.status === 'approved' || existing.data.status === 'suspended') {
      return { success: false, error: 'This application is already decided. A public name change goes through a separate request.' }
    }
    const { error } = await c.db.rpc('practice_resubmit_application', {
      p_name: input.displayName,
      p_url: input.websiteUrl,
      p_note: input.bio,
    })
    if (error) return fail('profile-resubmit', error.code)
    return loadPracticeProfile(c).then((loaded) =>
      loaded.success && loaded.data ? { success: true, data: loaded.data } : fail('profile-reload'),
    )
  }
  for (let i = 0; i < 5; i++) {
    const { error } = await c.db.from('practice_profiles').insert({
      user_id: c.userId,
      display_name: input.displayName,
      bio: input.bio,
      website_url: input.websiteUrl,
      referral_code: newShareCode(),
    })
    if (!error) {
      const loaded = await loadPracticeProfile(c)
      if (loaded.success && loaded.data) return { success: true, data: loaded.data }
      return fail('profile-reload')
    }
    if (error.code !== '23505') return fail('profile-insert', error.code)
  }
  return fail('profile-code')
}

export async function requestPublicName(c: PracticeContext, displayName: string): Promise<Result<null>> {
  const { error } = await c.db.rpc('practice_request_public_name', { p_name: displayName })
  if (error) {
    if ((error.message ?? '').includes('name unchanged')) {
      return { success: false, error: 'That name is already the public name, or the practice is not approved.' }
    }
    return fail('name-request', error.code)
  }
  return { success: true, data: null }
}

export async function listSpaces(c: PracticeContext): Promise<Result<PracticeSpace[]>> {
  const { data, error } = await c.db
    .from('practice_spaces')
    .select('id, user_id, client_user_id, title, themes, status, ended_at, created_at')
    .eq('user_id', c.userId)
    .order('created_at', { ascending: false })
    .limit(MAX_SPACES)
  if (error) return fail('spaces', error.code)
  return { success: true, data: ((data ?? []) as PracticeSpace[]).map((s) => ({ ...s, status: s.status === 'ended' ? 'ended' : 'open', themes: s.themes ?? [] })) }
}

export async function createSpace(
  c: PracticeContext,
  input: { title: string; themes: string[] },
): Promise<Result<{ id: string }>> {
  const profile = await loadPracticeProfile(c)
  if (!profile.success) return profile
  const blocked = approvedPractice(profile.data)
  if (blocked) return { success: false, error: blocked }
  const listed = await listSpaces(c)
  if (!listed.success) return listed
  if (listed.data.length >= MAX_SPACES) {
    return { success: false, error: `A practice can hold ${MAX_SPACES} spaces.` }
  }
  const { data, error } = await c.db
    .from('practice_spaces')
    .insert({ user_id: c.userId, title: input.title, themes: input.themes })
    .select('id')
    .maybeSingle()
  if (error || !data) return fail('space-insert', error?.code)
  return { success: true, data: { id: data.id as string } }
}

export async function loadOwnedSpace(
  c: PracticeContext,
  spaceId: string,
): Promise<Result<{ space: PracticeSpace; moments: PracticeMoment[]; invites: PracticeInvite[]; recaps: PracticeRecap[] }>> {
  const { data: space, error } = await c.db
    .from('practice_spaces')
    .select('id, user_id, client_user_id, title, themes, status, ended_at, created_at')
    .eq('id', spaceId)
    .eq('user_id', c.userId)
    .maybeSingle()
  if (error) return fail('space', error.code)
  if (!space) return { success: false, error: 'That space is no longer here.' }
  const [moments, invites, recaps] = await Promise.all([
    c.db.from('practice_moments').select('id, space_id, occurs_on, title, body').eq('space_id', spaceId).order('occurs_on'),
    c.db.from('practice_invites').select('id, space_id, expires_at, used_at, created_at').eq('space_id', spaceId).order('created_at', { ascending: false }),
    c.db.from('practice_recaps').select('id, covering_note, sent_at').eq('space_id', spaceId).order('sent_at', { ascending: false }),
  ])
  if (moments.error || invites.error || recaps.error) {
    return fail('space-load', (moments.error ?? invites.error ?? recaps.error)?.code)
  }
  const recapRows = (recaps.data ?? []) as Array<{ id: string; covering_note: string; sent_at: string }>
  const items = recapRows.length
    ? await c.db
        .from('practice_recap_items')
        .select('id, recap_id, occurs_on, moment_title, note_body')
        .in('recap_id', recapRows.map((r) => r.id))
    : { data: [], error: null }
  if (items.error) return fail('recap-items', items.error.code)
  const byRecap = new Map<string, PracticeRecap['items']>()
  for (const item of (items.data ?? []) as Array<PracticeRecap['items'][number] & { recap_id: string }>) {
    const list = byRecap.get(item.recap_id) ?? []
    list.push({ id: item.id, occurs_on: item.occurs_on, moment_title: item.moment_title, note_body: item.note_body })
    byRecap.set(item.recap_id, list)
  }
  return {
    success: true,
    data: {
      space: { ...(space as PracticeSpace), status: (space as PracticeSpace).status === 'ended' ? 'ended' : 'open', themes: (space as PracticeSpace).themes ?? [] },
      moments: (moments.data ?? []) as PracticeMoment[],
      invites: (invites.data ?? []) as PracticeInvite[],
      recaps: recapRows.map((r) => ({ ...r, items: byRecap.get(r.id) ?? [] })),
    },
  }
}

export async function addMoment(
  c: PracticeContext,
  input: { spaceId: string; occursOn: string; title: string; body: string },
): Promise<Result<null>> {
  const owned = await loadOwnedSpace(c, input.spaceId)
  if (!owned.success) return owned
  if (owned.data.space.status !== 'open') return { success: false, error: 'This space is closed.' }
  if (owned.data.moments.length >= MAX_MOMENTS) {
    return { success: false, error: `A space can hold ${MAX_MOMENTS} moments.` }
  }
  const { error } = await c.db.from('practice_moments').insert({
    user_id: c.userId,
    space_id: input.spaceId,
    occurs_on: input.occursOn,
    title: input.title,
    body: input.body,
  })
  return error ? fail('moment', error.code) : { success: true, data: null }
}

export async function createInvite(c: PracticeContext, spaceId: string): Promise<Result<{ token: string; expiresAt: string }>> {
  const owned = await loadOwnedSpace(c, spaceId)
  if (!owned.success) return owned
  if (owned.data.space.status !== 'open') return { success: false, error: 'This space is closed.' }
  if (owned.data.space.client_user_id) return { success: false, error: 'A client has already joined this space.' }
  const token = newInviteToken()
  const expiresAt = new Date(c.now.getTime() + INVITE_DAYS * 86_400_000).toISOString()
  const { error } = await c.db.from('practice_invites').insert({
    user_id: c.userId,
    space_id: spaceId,
    token_hash: hashInviteToken(token),
    expires_at: expiresAt,
  })
  if (error) return fail('invite', error.code)
  return { success: true, data: { token, expiresAt } }
}

export async function previewInvite(c: PracticeContext, token: string) {
  const { data, error } = await c.db.rpc('practice_invite_preview', { p_hash: hashInviteToken(token) })
  if (error) return fail('invite-preview', error.code)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return { success: false as const, error: 'This invite is no longer here.' }
  return { success: true as const, data: row as {
    space_id: string
    title: string
    practitioner_name: string
    expires_at: string
    used: boolean
    ended: boolean
  } }
}

export async function acceptInvite(c: PracticeContext, token: string): Promise<Result<{ spaceId: string }>> {
  const { data, error } = await c.db.rpc('practice_accept_invite', { p_hash: hashInviteToken(token) })
  if (error) {
    const message = error.message ?? ''
    if (message.includes('invite used')) return { success: false, error: 'This invite has already been used.' }
    if (message.includes('invite expired')) return { success: false, error: 'This invite has expired.' }
    if (message.includes('own invite')) return { success: false, error: 'This invite is for your client, not for you.' }
    if (message.includes('space taken')) return { success: false, error: 'Someone has already joined this space.' }
    if (message.includes('space closed')) return { success: false, error: 'This space is closed.' }
    if (message.includes('invite missing')) return { success: false, error: 'This invite is no longer here.' }
    return fail('invite-accept', error.code)
  }
  if (!data) return { success: false, error: 'This invite could not be accepted.' }
  return { success: true, data: { spaceId: data as string } }
}

export async function loadMemberSpace(c: PracticeContext, spaceId: string) {
  const space = await c.db.rpc('practice_space_for_member', { p_space: spaceId })
  if (space.error) return fail('member-space', space.error.code)
  const row = Array.isArray(space.data) ? space.data[0] : space.data
  if (!row) return { success: false as const, error: 'That space is no longer here.' }
  const moments = await c.db.rpc('practice_client_moments', { p_space: spaceId })
  if (moments.error) return fail('member-moments', moments.error.code)
  return {
    success: true as const,
    data: {
      space: row as {
        id: string
        title: string
        themes: string[]
        status: string
        user_id: string
        client_user_id: string | null
        practitioner_name: string
        practitioner_bio: string
        practitioner_url: string | null
      },
      moments: (moments.data ?? []) as PracticeMoment[],
    },
  }
}

export async function loadClientNotes(c: PracticeContext, spaceId: string): Promise<Result<PracticeNote[]>> {
  const { data, error } = await c.db
    .from('practice_notes')
    .select('id, moment_id, body, updated_at')
    .eq('space_id', spaceId)
    .eq('user_id', c.userId)
  if (error) return fail('notes', error.code)
  return { success: true, data: (data ?? []) as PracticeNote[] }
}

export async function saveNote(
  c: PracticeContext,
  input: { spaceId: string; momentId: string; body: string },
): Promise<Result<null>> {
  const member = await loadMemberSpace(c, input.spaceId)
  if (!member.success) return member
  if (member.data.space.client_user_id !== c.userId) {
    return { success: false, error: 'Only the client can keep notes here.' }
  }
  if (member.data.space.status !== 'open') return { success: false, error: 'This space is closed.' }
  if (!member.data.moments.some((m) => m.id === input.momentId)) {
    return { success: false, error: 'That moment is no longer here.' }
  }
  const { error } = await c.db.from('practice_notes').upsert(
    {
      user_id: c.userId,
      space_id: input.spaceId,
      moment_id: input.momentId,
      body: input.body,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,moment_id' },
  )
  return error ? fail('note', error.code) : { success: true, data: null }
}

export async function sendRecap(
  c: PracticeContext,
  input: { spaceId: string; noteIds: string[]; coveringNote: string },
): Promise<Result<null>> {
  const { error } = await c.db.rpc('practice_send_recap', {
    p_space: input.spaceId,
    p_note_ids: input.noteIds,
    p_covering: input.coveringNote,
  })
  if (error) {
    const message = error.message ?? ''
    if (message.includes('no notes')) return { success: false, error: 'Choose at least one note to send.' }
    if (message.includes('not the client')) return { success: false, error: 'Only the client can send a recap.' }
    if (message.includes('space closed')) return { success: false, error: 'This space is closed.' }
    if (message.includes('note missing')) return { success: false, error: 'One of those notes is no longer here.' }
    return fail('recap', error.code)
  }
  return { success: true, data: null }
}

export async function loadClientRecaps(c: PracticeContext, spaceId: string): Promise<Result<PracticeRecap[]>> {
  const recaps = await c.db
    .from('practice_recaps')
    .select('id, covering_note, sent_at')
    .eq('space_id', spaceId)
    .eq('user_id', c.userId)
    .order('sent_at', { ascending: false })
  if (recaps.error) return fail('client-recaps', recaps.error.code)
  const recapRows = (recaps.data ?? []) as Array<{ id: string; covering_note: string; sent_at: string }>
  const items = recapRows.length
    ? await c.db.from('practice_recap_items').select('id, recap_id, occurs_on, moment_title, note_body').in('recap_id', recapRows.map((r) => r.id))
    : { data: [], error: null }
  if (items.error) return fail('client-recap-items', items.error.code)
  const byRecap = new Map<string, PracticeRecap['items']>()
  for (const item of (items.data ?? []) as Array<PracticeRecap['items'][number] & { recap_id: string }>) {
    const list = byRecap.get(item.recap_id) ?? []
    list.push({ id: item.id, occurs_on: item.occurs_on, moment_title: item.moment_title, note_body: item.note_body })
    byRecap.set(item.recap_id, list)
  }
  return { success: true, data: recapRows.map((r) => ({ ...r, items: byRecap.get(r.id) ?? [] })) }
}

export async function endSpace(c: PracticeContext, spaceId: string): Promise<Result<null>> {
  const { error } = await c.db.rpc('practice_end_space', { p_space: spaceId })
  if (error) {
    if ((error.message ?? '').includes('not a member')) return { success: false, error: 'That space is no longer here.' }
    return fail('end', error.code)
  }
  return { success: true, data: null }
}

export async function listJoinedSpaces(c: PracticeContext): Promise<Result<PracticeSpace[]>> {
  const { data, error } = await c.db
    .from('practice_spaces')
    .select('id, user_id, client_user_id, title, themes, status, ended_at, created_at')
    .eq('client_user_id', c.userId)
    .order('created_at', { ascending: false })
    .limit(MAX_SPACES)
  if (error) return fail('joined-spaces', error.code)
  return { success: true, data: ((data ?? []) as PracticeSpace[]).map((s) => ({ ...s, status: s.status === 'ended' ? 'ended' : 'open', themes: s.themes ?? [] })) }
}

export async function listGuides(c: PracticeContext): Promise<Result<PracticeGuide[]>> {
  const { data, error } = await c.db
    .from('practice_guides')
    .select('id, title, credit, original_url, plan_year, share_code, published_at, taken_down_at')
    .eq('user_id', c.userId)
    .order('created_at', { ascending: false })
    .limit(MAX_GUIDES)
  if (error) return fail('guides', error.code)
  return { success: true, data: (data ?? []) as PracticeGuide[] }
}

export async function createGuide(
  c: PracticeContext,
  input: { title: string; originalUrl: string; planYear: number },
): Promise<Result<{ id: string }>> {
  const profile = await loadPracticeProfile(c)
  if (!profile.success) return profile
  const blocked = approvedPractice(profile.data)
  if (blocked) return { success: false, error: blocked }
  const listed = await listGuides(c)
  if (!listed.success) return listed
  if (listed.data.length >= MAX_GUIDES) return { success: false, error: `A practice can hold ${MAX_GUIDES} guides.` }
  for (let i = 0; i < 5; i++) {
    const { data, error } = await c.db
      .from('practice_guides')
      .insert({
        user_id: c.userId,
        title: input.title,
        original_url: input.originalUrl,
        plan_year: input.planYear,
        share_code: newShareCode(),
      })
      .select('id')
      .maybeSingle()
    if (!error && data) return { success: true, data: { id: data.id as string } }
    if (error?.code !== '23505') return fail('guide-insert', error?.code)
  }
  return fail('guide-code')
}

export async function loadOwnedGuide(c: PracticeContext, guideId: string) {
  const { data: guide, error } = await c.db
    .from('practice_guides')
    .select('id, title, credit, original_url, plan_year, share_code, published_at, taken_down_at')
    .eq('id', guideId)
    .eq('user_id', c.userId)
    .maybeSingle()
  if (error) return fail('guide', error.code)
  if (!guide) return { success: false as const, error: 'That guide is no longer here.' }
  const entries = await c.db
    .from('practice_guide_entries')
    .select('id, occurs_on, title, body')
    .eq('guide_id', guideId)
    .order('occurs_on')
  if (entries.error) return fail('guide-entries', entries.error.code)
  return { success: true as const, data: { guide: guide as PracticeGuide, entries: (entries.data ?? []) as PracticeGuideEntry[] } }
}

export async function addGuideEntry(
  c: PracticeContext,
  input: { guideId: string; occursOn: string; title: string; body: string },
): Promise<Result<null>> {
  const owned = await loadOwnedGuide(c, input.guideId)
  if (!owned.success) return owned
  if (owned.data.entries.length >= MAX_ENTRIES) {
    return { success: false, error: `A guide can hold ${MAX_ENTRIES} entries.` }
  }
  const { error } = await c.db.from('practice_guide_entries').insert({
    user_id: c.userId,
    guide_id: input.guideId,
    occurs_on: input.occursOn,
    title: input.title,
    body: input.body,
  })
  return error ? fail('entry', error.code) : { success: true, data: null }
}

export async function publishGuide(c: PracticeContext, guideId: string): Promise<Result<null>> {
  const owned = await loadOwnedGuide(c, guideId)
  if (!owned.success) return owned
  if (owned.data.guide.taken_down_at) return { success: false, error: 'This guide was taken down and cannot be published again.' }
  if (!owned.data.entries.length) return { success: false, error: 'Add at least one dated entry before publishing.' }
  const { error } = await c.db.rpc('practice_publish_guide', { p_guide: guideId })
  if (error) {
    const message = error.message ?? ''
    if (message.includes('guide taken down')) return { success: false, error: 'This guide was taken down and cannot be published again.' }
    if (message.includes('practice not approved')) return { success: false, error: 'An approved practice is needed before this step.' }
    if (message.includes('no entries')) return { success: false, error: 'Add at least one dated entry before publishing.' }
    return fail('publish', error.code)
  }
  return { success: true, data: null }
}

export async function loadGuideByCode(c: PracticeContext, code: string) {
  const guide = await c.db.rpc('practice_guide_by_code', { p_code: code })
  if (guide.error) return fail('guide-code', guide.error.code)
  const row = Array.isArray(guide.data) ? guide.data[0] : guide.data
  if (!row) return { success: false as const, error: 'That guide is no longer here.' }
  const entries = await c.db.rpc('practice_guide_entries_by_code', { p_code: code })
  if (entries.error) return fail('guide-code-entries', entries.error.code)
  const follow = await c.db
    .from('practice_guide_follows')
    .select('id, unfollowed_at')
    .eq('guide_id', (row as { id: string }).id)
    .eq('user_id', c.userId)
    .maybeSingle()
  const reflections = await c.db
    .from('practice_guide_reflections')
    .select('id, entry_id, body')
    .eq('guide_id', (row as { id: string }).id)
    .eq('user_id', c.userId)
  return {
    success: true as const,
    data: {
      guide: row as {
        id: string
        title: string
        credit: string
        original_url: string
        plan_year: number
        share_code: string
        practitioner_user_id: string
        practitioner_name: string
      },
      entries: (entries.data ?? []) as PracticeGuideEntry[],
      following: Boolean(follow.data && !follow.data.unfollowed_at),
      reflections: (reflections.data ?? []) as Array<{ id: string; entry_id: string; body: string }>,
    },
  }
}

export async function followGuide(c: PracticeContext, code: string): Promise<Result<{ guideId: string }>> {
  const { data, error } = await c.db.rpc('practice_follow_guide', { p_code: code })
  if (error) {
    if ((error.message ?? '').includes('guide missing')) return { success: false, error: 'That guide is no longer here.' }
    return fail('follow', error.code)
  }
  return { success: true, data: { guideId: data as string } }
}

export async function unfollowGuide(c: PracticeContext, guideId: string): Promise<Result<null>> {
  const { error } = await c.db.rpc('practice_unfollow_guide', { p_guide: guideId })
  return error ? fail('unfollow', error.code) : { success: true, data: null }
}

export async function saveGuideReflection(
  c: PracticeContext,
  input: { guideId: string; entryId: string; body: string },
): Promise<Result<null>> {
  const { error } = await c.db.from('practice_guide_reflections').upsert(
    {
      user_id: c.userId,
      guide_id: input.guideId,
      entry_id: input.entryId,
      body: input.body,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,entry_id' },
  )
  return error ? fail('reflection', error.code) : { success: true, data: null }
}

export async function loadProfileByCode(c: PracticeContext, code: string) {
  const { data, error } = await c.db.rpc('practice_profile_by_code', { p_code: code })
  if (error) return fail('code', error.code)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return { success: false as const, error: 'That referral link is no longer here.' }
  return { success: true as const, data: row as {
    display_name: string
    bio: string
    website_url: string | null
    referral_code: string
    practitioner_user_id: string
  } }
}

export async function recordCodeReferral(c: PracticeContext, code: string): Promise<Result<null>> {
  const { error } = await c.db.rpc('practice_record_code_referral', { p_code: code })
  if (error) {
    if ((error.message ?? '').includes('code missing')) return { success: false, error: 'That referral link is no longer here.' }
    return fail('code-referral', error.code)
  }
  return { success: true, data: null }
}

export async function submitOptOut(
  c: PracticeContext,
  input: { astrologerName: string; workUrl: string | null; note: string },
): Promise<Result<null>> {
  const { error } = await c.db.from('practice_opt_outs').insert({
    user_id: c.userId,
    astrologer_name: input.astrologerName,
    work_url: input.workUrl,
    note: input.note,
  })
  if (error) return fail('opt-out', error.code)
  const { notifyPracticeAdmin } = await import('./notify-admin')
  await notifyPracticeAdmin('Practice opt-out request', [
    'A request to leave a name or work out of Kairos is waiting in admin.',
    `Name: ${input.astrologerName}`,
    input.workUrl ? `Work: ${input.workUrl}` : 'Work: none given',
    input.note ? `Note: ${input.note}` : 'Note: none',
  ])
  return { success: true, data: null }
}

export async function countReferrals(c: PracticeContext): Promise<number> {
  const { count, error } = await c.db
    .from('practice_referrals')
    .select('id', { count: 'exact', head: true })
    .eq('practitioner_user_id', c.userId)
  return error ? 0 : count ?? 0
}
