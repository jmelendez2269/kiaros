import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createJournalEntry } from '@/lib/journal/entry-service'
import { cleanConversation } from '@/lib/journal/conversation-cleanup'
import { createServerSupabase } from '@/lib/supabase/server'
import type { Database } from '@/types/database'
import { historyImportCopy } from './copy'
import { clip, isIsoDate } from './dates'
import { dedupeKey } from './dedupe'
import { exportBundleMarkdown, exportFileName, pieceToMarkdown, type ExportPiece } from './export-markdown'
import {
  BODY_MAX,
  BULK_REVIEW_MAX,
  EXPORT_PAGE_SIZE,
  INBOX_BATCH_MAX,
  INBOX_PENDING_MAX,
  LIFE_STORY_MAX,
  PHOTO_MONTHLY_MAX,
  TITLE_MAX,
  TRANSCRIPT_MAX,
  type Destination,
} from './limits'
import { resolveNatalChart, stampSky, type ProfileSkyInput } from './sky'
import type { InboxItem, IncomingPiece, KeepInput, LifeStoryItem } from './types'
import { writeStoreZip } from './zip'
import { journalBodyForKeep, turnsWereSplit } from './keep-body'

export { journalBodyForKeep, turnsWereSplit }

type LooseClient = SupabaseClient<Database> & {
  from: (table: string) => ReturnType<SupabaseClient<Database>['from']>
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>
}

async function memberDb(): Promise<LooseClient> {
  return (await createServerSupabase()) as unknown as LooseClient
}

const INBOX_SELECT =
  'id, user_id, title, body, original_date, source, author_kind, status, dedupe_key, destination, destination_id, include_in_insights, include_in_stelloquy, transcript, created_at, updated_at'

export async function listInbox(profileId: string, status: InboxItem['status'] = 'pending'): Promise<InboxItem[]> {
  const db = await memberDb()
  const { data, error } = await db
    .from('history_inbox_items')
    .select(INBOX_SELECT)
    .eq('user_id', profileId)
    .eq('status', status)
    .order('original_date', { ascending: true, nullsFirst: true })
    .limit(INBOX_PENDING_MAX)
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as InboxItem[]
}

export async function enqueuePieces(
  profileId: string,
  pieces: IncomingPiece[],
): Promise<{ added: number; skipped: number; leftOut: string[]; error?: string }> {
  if (pieces.length === 0) return { added: 0, skipped: 0, leftOut: [] }
  if (pieces.length > INBOX_BATCH_MAX) {
    return { added: 0, skipped: 0, leftOut: [], error: historyImportCopy.errors.batch }
  }
  const db = await memberDb()
  const { count } = await db
    .from('history_inbox_items')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', profileId)
    .eq('status', 'pending')
  const room = Math.max(0, INBOX_PENDING_MAX - (count ?? 0))
  const accepted = pieces.slice(0, room)
  const leftOut = pieces.slice(room).map((piece) => piece.title?.trim() || piece.body.slice(0, 40))

  let added = 0
  let skipped = 0
  for (const piece of accepted) {
    if (piece.date && !isIsoDate(piece.date)) {
      skipped++
      continue
    }
    const body = clip(piece.body, BODY_MAX)
    if (!body) {
      skipped++
      continue
    }
    const title = piece.title ? clip(piece.title, TITLE_MAX) : null
    const key = dedupeKey({ source: piece.source, date: piece.date ?? '', title, body })
    const { error } = await db.from('history_inbox_items').insert({
      user_id: profileId,
      title,
      body,
      original_date: piece.date && isIsoDate(piece.date) ? piece.date : null,
      source: piece.source,
      author_kind: piece.authorKind,
      dedupe_key: key,
      include_in_insights: false,
      include_in_stelloquy: false,
      transcript: piece.transcript ? clip(piece.transcript, TRANSCRIPT_MAX) : null,
    })
    if (error) {
      if (error.code === '23505') skipped++
      else return { added, skipped, leftOut, error: historyImportCopy.errors.save }
    } else added++
  }
  return { added, skipped, leftOut }
}

export async function updateInboxItem(
  profileId: string,
  id: string,
  patch: { date?: string; title?: string | null; body?: string },
): Promise<{ error?: string }> {
  const db = await memberDb()
  const update: Record<string, string | null> = { updated_at: new Date().toISOString() }
  if (patch.date) {
    if (!isIsoDate(patch.date)) return { error: historyImportCopy.errors.save }
    update.original_date = patch.date
  }
  if (patch.title !== undefined) update.title = patch.title ? clip(patch.title, TITLE_MAX) : null
  if (patch.body !== undefined) {
    const body = clip(patch.body, BODY_MAX)
    if (!body) return { error: historyImportCopy.errors.save }
    update.body = body
  }
  const { error } = await db
    .from('history_inbox_items')
    .update(update)
    .eq('id', id)
    .eq('user_id', profileId)
    .eq('status', 'pending')
  if (error) return { error: historyImportCopy.errors.save }
  return {}
}

export async function discardInboxItem(profileId: string, id: string): Promise<{ error?: string }> {
  const db = await memberDb()
  const { data, error } = await db
    .from('history_inbox_items')
    .update({
      status: 'discarded',
      title: null,
      body: '',
      transcript: null,
      dedupe_key: `discarded-${id}`,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('user_id', profileId)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()
  if (error || !data) return { error: historyImportCopy.errors.save }
  return {}
}

async function releaseClaim(db: LooseClient, profileId: string, id: string) {
  await db
    .from('history_inbox_items')
    .update({ status: 'pending', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', profileId)
    .eq('status', 'keeping')
}

export async function keepInboxItem(profileId: string, input: KeepInput): Promise<{ error?: string; id?: string }> {
  const db = await memberDb()
  const { data: claimed, error: claimError } = await db
    .from('history_inbox_items')
    .update({ status: 'keeping', updated_at: new Date().toISOString() })
    .eq('id', input.id)
    .eq('user_id', profileId)
    .eq('status', 'pending')
    .select(INBOX_SELECT)
    .maybeSingle()
  if (claimError) return { error: historyImportCopy.errors.save }
  if (!claimed) return { error: historyImportCopy.errors.keeping }
  const item = claimed as unknown as InboxItem
  const date = isIsoDate(input.date) ? input.date : item.original_date
  const body = clip(input.body || item.body, BODY_MAX)
  const title = input.title !== undefined ? (input.title ? clip(input.title, TITLE_MAX) : null) : item.title
  if (!date || !isIsoDate(date)) {
    await releaseClaim(db, profileId, item.id)
    return { error: historyImportCopy.errors.needDate }
  }
  if (!body) {
    await releaseClaim(db, profileId, item.id)
    return { error: historyImportCopy.errors.save }
  }

  const ai = item.author_kind === 'ai'
  if (ai && input.destination === 'moment') {
    await releaseClaim(db, profileId, item.id)
    return { error: historyImportCopy.errors.aiMoment }
  }
  const includeInsights = ai ? false : Boolean(input.includeInInsights)
  const includeStelloquy = ai ? false : Boolean(input.includeInStelloquy)
  if (ai && (input.includeInInsights || input.includeInStelloquy)) {
    await releaseClaim(db, profileId, item.id)
    return { error: historyImportCopy.errors.aiInsights }
  }

  let destinationId: string
  try {
    if (input.destination === 'moment') {
      const { data: moment, error } = await db
        .from('personal_moments')
        .insert({
          user_id: profileId,
          kind: input.momentKind ?? (item.source === 'turning_point' ? 'Milestone' : 'Chapter'),
          title: title || clip(body, TITLE_MAX),
          day: date,
        })
        .select('id')
        .single()
      if (error || !moment) {
        await releaseClaim(db, profileId, item.id)
        return { error: historyImportCopy.errors.save }
      }
      destinationId = (moment as { id: string }).id
    } else {
      const created = await saveJournalFromInbox({
        item,
        title,
        body,
        date,
        includeInsights,
        includeStelloquy,
      })
      if (!created.success) {
        await releaseClaim(db, profileId, item.id)
        return { error: created.error }
      }
      destinationId = created.id
    }
  } catch {
    await releaseClaim(db, profileId, item.id)
    return { error: historyImportCopy.errors.save }
  }

  const { error: markError } = await db
    .from('history_inbox_items')
    .update({
      status: 'imported',
      original_date: date,
      title,
      body,
      destination: input.destination,
      destination_id: destinationId,
      include_in_insights: includeInsights,
      include_in_stelloquy: includeStelloquy,
      updated_at: new Date().toISOString(),
    })
    .eq('id', item.id)
    .eq('user_id', profileId)
    .eq('status', 'keeping')
  if (markError) return { error: historyImportCopy.errors.save, id: destinationId }
  return { id: destinationId }
}

async function saveJournalFromInbox(params: {
  item: InboxItem
  title: string | null
  body: string
  date: string
  includeInsights: boolean
  includeStelloquy: boolean
}): Promise<{ success: true; id: string } | { success: false; error: string }> {
  const consent = {
    include_in_insights: params.includeInsights,
    include_in_stelloquy: params.includeStelloquy,
  }
  const visible = journalBodyForKeep(params.body, params.item.transcript)
  if (params.item.author_kind === 'ai') {
    const transcript = params.item.transcript || params.body
    const cleaned = cleanConversation(transcript)
    if (turnsWereSplit(cleaned.turns)) {
      const from = params.item.source === 'chatgpt' ? 'chatgpt' : 'other_ai'
      const result = await createJournalEntry({
        title: params.title,
        body: visible,
        entryDate: params.date,
        consent,
        source: 'reading_import',
        imported: { from, transcript, turns: cleaned.turns },
        persistExplicitConsent: true,
        refreshPatternsOnlyWhenIncluded: true,
      })
      if (!result.success) return { success: false, error: result.error }
      return { success: true, id: result.data.id }
    }
    const result = await createJournalEntry({
      title: params.title,
      body: visible,
      entryDate: params.date,
      consent,
      source: 'journal_api',
      persistExplicitConsent: true,
      refreshPatternsOnlyWhenIncluded: true,
    })
    if (!result.success) return { success: false, error: result.error }
    return { success: true, id: result.data.id }
  }
  const result = await createJournalEntry({
    title: params.title,
    body: visible,
    entryDate: params.date,
    consent,
    source: 'journal_api',
    persistExplicitConsent: true,
    refreshPatternsOnlyWhenIncluded: true,
  })
  if (!result.success) return { success: false, error: result.error }
  return { success: true, id: result.data.id }
}

export async function bulkReview(
  profileId: string,
  action: 'keep' | 'discard',
  ids: string[],
): Promise<{ done: number; failed: number; error?: string }> {
  const unique = [...new Set(ids)].slice(0, BULK_REVIEW_MAX)
  if (unique.length === 0) return { done: 0, failed: 0, error: historyImportCopy.errors.save }
  let done = 0
  let failed = 0
  for (const id of unique) {
    if (action === 'discard') {
      const result = await discardInboxItem(profileId, id)
      if (result.error) failed++
      else done++
      continue
    }
    const db = await memberDb()
    const { data } = await db
      .from('history_inbox_items')
      .select(INBOX_SELECT)
      .eq('id', id)
      .eq('user_id', profileId)
      .eq('status', 'pending')
      .maybeSingle()
    const item = data as unknown as InboxItem | null
    if (!item?.original_date) {
      failed++
      continue
    }
    const result = await keepInboxItem(profileId, {
      id,
      date: item.original_date,
      title: item.title,
      body: item.body,
      destination: item.author_kind === 'ai' ? 'journal' : item.source === 'turning_point' ? 'moment' : 'journal',
      includeInInsights: false,
      includeInStelloquy: false,
    })
    if (result.error) failed++
    else done++
  }
  return { done, failed }
}

async function loadProfileSky(profileId: string): Promise<ProfileSkyInput | null> {
  const db = await memberDb()
  const { data } = await db
    .from('user_profiles')
    .select(
      'id, natal_chart, house_system, birth_date, birth_time, birth_time_unknown, birth_tz, birth_lat, birth_lng',
    )
    .eq('id', profileId)
    .maybeSingle()
  return (data as ProfileSkyInput | null) ?? null
}

export async function loadLifeStory(profileId: string): Promise<LifeStoryItem[]> {
  const db = await memberDb()
  const profile = await loadProfileSky(profileId)
  const natal = profile ? resolveNatalChart(profile) : null
  const { data: imported } = await db
    .from('history_inbox_items')
    .select(INBOX_SELECT)
    .eq('user_id', profileId)
    .eq('status', 'imported')
    .order('original_date', { ascending: true })
    .limit(LIFE_STORY_MAX)
  const items = (imported ?? []) as unknown as InboxItem[]
  return items.flatMap((item) => {
    if (!item.original_date) return []
    const sky = stampSky(item.original_date, natal, profileId)
    const kind = item.destination === 'moment' ? 'moment' : 'journal'
    const href =
      kind === 'journal' && item.destination_id
        ? `/journal?entry=${item.destination_id}`
        : '/insights/connections'
    return [
      {
        id: item.id,
        date: item.original_date,
        title: item.title || item.body.slice(0, 80),
        body: item.body,
        kind,
        href,
        moon: sky.moon,
        transits: sky.transits,
      },
    ]
  })
}

export async function photosUsedThisMonth(profileId: string): Promise<number> {
  const db = await memberDb()
  const start = new Date()
  const month = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}-01`
  const { data } = await db
    .from('history_photo_attempts')
    .select('attempts')
    .eq('user_id', profileId)
    .eq('period_month', month)
    .maybeSingle()
  return (data as { attempts?: number } | null)?.attempts ?? 0
}

export async function claimPhotoAttempt(): Promise<boolean> {
  const db = await memberDb()
  const { data, error } = await db.rpc('claim_history_photo_attempt', { p_limit: PHOTO_MONTHLY_MAX })
  if (error) return false
  return typeof data === 'number' && data > 0
}

async function pageRows<T>(
  load: (from: number, to: number) => Promise<T[]>,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += EXPORT_PAGE_SIZE) {
    const page = await load(from, from + EXPORT_PAGE_SIZE - 1)
    out.push(...page)
    if (page.length < EXPORT_PAGE_SIZE) break
  }
  return out
}

export async function buildHistoryExport(
  profileId: string,
  format: 'zip' | 'md',
): Promise<{ bytes: Uint8Array; filename: string; contentType: string }> {
  const db = await memberDb()
  const profile = await loadProfileSky(profileId)
  const natal = profile ? resolveNatalChart(profile) : null
  const journals = await pageRows(async (from, to) => {
    const { data } = await db
      .from('journal_entries')
      .select('id, title, body, entry_date, lunar_phase, lunar_sign, transit_context, entry_source')
      .eq('user_id', profileId)
      .order('entry_date', { ascending: true })
      .range(from, to)
    return (data ?? []) as Array<{
      title: string | null
      body: string
      entry_date: string
      lunar_phase: string | null
      lunar_sign: string | null
      entry_source: string
    }>
  })
  const moments = await pageRows(async (from, to) => {
    const { data } = await db
      .from('personal_moments')
      .select('id, title, day, kind')
      .eq('user_id', profileId)
      .order('day', { ascending: true })
      .range(from, to)
    return (data ?? []) as Array<{ title: string; day: string; kind: string }>
  })

  const pieces: ExportPiece[] = []
  for (const row of journals) {
    if (row.entry_source === 'reading_import') continue
    const sky = stampSky(row.entry_date, natal, profileId)
    pieces.push({
      kind: 'journal',
      date: row.entry_date,
      title: row.title,
      body: row.body,
      sky: {
        ...sky,
        moon: row.lunar_phase && row.lunar_sign ? `${row.lunar_phase} Moon in ${row.lunar_sign}` : sky.moon,
        moonSign: row.lunar_sign ?? sky.moonSign,
      },
    })
  }
  for (const row of moments) {
    const sky = stampSky(row.day, natal, profileId)
    pieces.push({
      kind: 'moment',
      date: row.day,
      title: row.title,
      body: `${row.kind}: ${row.title}`,
      sky,
    })
  }
  pieces.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))

  if (format === 'md') {
    const text = exportBundleMarkdown(pieces)
    return {
      bytes: new TextEncoder().encode(text),
      filename: 'kairos-history.md',
      contentType: 'text/markdown; charset=utf-8',
    }
  }
  const encoder = new TextEncoder()
  const zip = writeStoreZip(
    pieces.map((piece, index) => ({
      name: exportFileName(piece, index),
      data: encoder.encode(pieceToMarkdown(piece)),
    })),
  )
  return { bytes: zip, filename: 'kairos-history.zip', contentType: 'application/zip' }
}
