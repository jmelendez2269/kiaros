import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createJournalEntry } from '@/lib/journal/entry-service'
import { composeReadingBody } from '@/lib/journal/reading-import'
import { cleanConversation } from '@/lib/journal/conversation-cleanup'
import { createServerSupabase } from '@/lib/supabase/server'
import type { Database } from '@/types/database'
import { historyImportCopy } from './copy'
import { clip, isIsoDate } from './dates'
import { dedupeKey } from './dedupe'
import { exportBundleMarkdown, exportFileName, pieceToMarkdown, type ExportPiece } from './export-markdown'
import {
  BODY_MAX,
  EXPORT_ENTRY_MAX,
  INBOX_BATCH_MAX,
  INBOX_PENDING_MAX,
  LIFE_STORY_MAX,
  PHOTO_MONTHLY_MAX,
  TITLE_MAX,
  type Destination,
} from './limits'
import { resolveNatalChart, stampSky, type ProfileSkyInput } from './sky'
import type { InboxItem, IncomingPiece, KeepInput, LifeStoryItem } from './types'
import { writeStoreZip } from './zip'

type LooseClient = SupabaseClient<Database> & {
  from: (table: string) => ReturnType<SupabaseClient<Database>['from']>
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
    .order('original_date', { ascending: true })
    .limit(INBOX_PENDING_MAX)
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as InboxItem[]
}

export async function enqueuePieces(
  profileId: string,
  pieces: IncomingPiece[],
): Promise<{ added: number; skipped: number; error?: string }> {
  if (pieces.length === 0) return { added: 0, skipped: 0 }
  if (pieces.length > INBOX_BATCH_MAX) return { added: 0, skipped: 0, error: historyImportCopy.errors.batch }
  const db = await memberDb()
  const { count } = await db
    .from('history_inbox_items')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', profileId)
    .eq('status', 'pending')
  if ((count ?? 0) + pieces.length > INBOX_PENDING_MAX) {
    return { added: 0, skipped: 0, error: historyImportCopy.errors.batch }
  }

  let added = 0
  let skipped = 0
  for (const piece of pieces) {
    if (!isIsoDate(piece.date)) {
      skipped++
      continue
    }
    const body = clip(piece.body, BODY_MAX)
    if (!body) {
      skipped++
      continue
    }
    const title = piece.title ? clip(piece.title, TITLE_MAX) : null
    const key = dedupeKey({ source: piece.source, date: piece.date, title, body })
    const { error } = await db.from('history_inbox_items').insert({
      user_id: profileId,
      title,
      body,
      original_date: piece.date,
      source: piece.source,
      author_kind: piece.authorKind,
      status: 'pending',
      dedupe_key: key,
      include_in_insights: false,
      include_in_stelloquy: false,
      transcript: piece.transcript ? clip(piece.transcript, 60_000) : null,
    })
    if (error) {
      if (error.code === '23505') skipped++
      else return { added, skipped, error: historyImportCopy.errors.save }
    } else added++
  }
  return { added, skipped }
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
  const { error } = await db
    .from('history_inbox_items')
    .update({ status: 'discarded', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', profileId)
    .eq('status', 'pending')
  if (error) return { error: historyImportCopy.errors.save }
  return {}
}

export async function keepInboxItem(profileId: string, input: KeepInput): Promise<{ error?: string; id?: string }> {
  const db = await memberDb()
  const { data: row, error: readError } = await db
    .from('history_inbox_items')
    .select(INBOX_SELECT)
    .eq('id', input.id)
    .eq('user_id', profileId)
    .eq('status', 'pending')
    .maybeSingle()
  if (readError || !row) return { error: historyImportCopy.errors.save }
  const item = row as unknown as InboxItem
  const date = isIsoDate(input.date) ? input.date : item.original_date
  const body = clip(input.body || item.body, BODY_MAX)
  const title = input.title !== undefined ? (input.title ? clip(input.title, TITLE_MAX) : null) : item.title
  if (!body) return { error: historyImportCopy.errors.save }

  const ai = item.author_kind === 'ai'
  if (ai && input.destination === 'moment') return { error: historyImportCopy.errors.aiMoment }
  const includeInsights = ai ? false : Boolean(input.includeInInsights)
  const includeStelloquy = ai ? false : Boolean(input.includeInStelloquy)
  if (ai && (input.includeInInsights || input.includeInStelloquy)) {
    return { error: historyImportCopy.errors.aiInsights }
  }

  let destinationId: string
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
    if (error || !moment) return { error: historyImportCopy.errors.save }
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
    if (!created.success) return { error: created.error }
    destinationId = created.id
    await db
      .from('journal_entries')
      .update({
        include_in_insights: includeInsights,
        include_in_stelloquy: includeStelloquy,
      })
      .eq('id', destinationId)
      .eq('user_id', profileId)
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
  if (markError) return { error: historyImportCopy.errors.save }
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
  if (params.item.author_kind === 'ai') {
    const transcript = params.item.transcript || params.body
    const cleaned = cleanConversation(transcript)
    const turns =
      cleaned.turns.length > 0
        ? cleaned.turns
        : [
            { role: 'member' as const, text: params.body },
            { role: 'other' as const, text: transcript },
          ]
    const from = params.item.source === 'chatgpt' ? 'chatgpt' : 'other_ai'
    const result = await createJournalEntry({
      title: params.title,
      body: composeReadingBody({ title: params.title ?? '', source: from, turns }),
      entryDate: params.date,
      consent,
      source: 'reading_import',
      imported: { from, transcript, turns },
    })
    if (!result.success) return { success: false, error: result.error }
    return { success: true, id: result.data.id }
  }
  const result = await createJournalEntry({
    title: params.title,
    body: params.body,
    entryDate: params.date,
    consent,
    source: 'journal_api',
  })
  if (!result.success) return { success: false, error: result.error }
  return { success: true, id: result.data.id }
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
  return items.map((item) => {
    const sky = stampSky(item.original_date, natal, profileId)
    const kind = item.destination === 'moment' ? 'moment' : 'journal'
    const href =
      kind === 'journal' && item.destination_id
        ? `/journal?entry=${item.destination_id}`
        : '/insights/connections'
    return {
      id: item.id,
      date: item.original_date,
      title: item.title || item.body.slice(0, 80),
      body: item.body,
      kind,
      href,
      moon: sky.moon,
      transits: sky.transits,
    }
  })
}

export async function photosUsedThisMonth(profileId: string): Promise<number> {
  const db = await memberDb()
  const start = new Date()
  const month = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}-01`
  const { count } = await db
    .from('history_inbox_items')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', profileId)
    .eq('source', 'photo')
    .gte('created_at', `${month}T00:00:00Z`)
  return count ?? 0
}

export async function photoCapReached(profileId: string): Promise<boolean> {
  return (await photosUsedThisMonth(profileId)) >= PHOTO_MONTHLY_MAX
}

export async function buildHistoryExport(
  profileId: string,
  format: 'zip' | 'md',
): Promise<{ bytes: Uint8Array; filename: string; contentType: string }> {
  const db = await memberDb()
  const profile = await loadProfileSky(profileId)
  const natal = profile ? resolveNatalChart(profile) : null
  const [{ data: journals }, { data: moments }] = await Promise.all([
    db
      .from('journal_entries')
      .select('id, title, body, entry_date, lunar_phase, lunar_sign, transit_context, entry_source')
      .eq('user_id', profileId)
      .order('entry_date', { ascending: true })
      .limit(EXPORT_ENTRY_MAX),
    db
      .from('personal_moments')
      .select('id, title, day, kind')
      .eq('user_id', profileId)
      .order('day', { ascending: true })
      .limit(EXPORT_ENTRY_MAX),
  ])

  const pieces: ExportPiece[] = []
  for (const row of (journals ?? []) as Array<{
    title: string | null
    body: string
    entry_date: string
    lunar_phase: string | null
    lunar_sign: string | null
    entry_source: string
  }>) {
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
  for (const row of (moments ?? []) as Array<{ title: string; day: string; kind: string }>) {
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
