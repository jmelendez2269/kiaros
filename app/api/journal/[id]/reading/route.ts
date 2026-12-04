import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { generateKairosRead, KAIROS_READ_MODEL } from '@/lib/ai/kairos-read-generator'
import {
  buildKairosReadUserPrompt,
  describeBlueprintContext,
  describeConversation,
  describeDaySky,
  describeNatalChart,
} from '@/lib/ai/kairos-read-system-prompt'
import { getMonthlyUsage, recordUsage } from '@/lib/ai/usage'
import { loadBlueprintForYear } from '@/lib/blueprint/load'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isReadingImportEnabled } from '@/lib/feature-flags'
import { cleanConversation } from '@/lib/journal/conversation-cleanup'
import {
  composeReadingBody,
  conversationTurnSchema,
  isReadingSource,
  KAIROS_READS_PER_MONTH,
  sniffPhotoType,
  type ConversationTurn,
} from '@/lib/journal/reading-import'
import { followUpFromRow } from '@/lib/journal/reading-follow-up'
import { JOURNAL_PHOTO_BUCKET } from '@/lib/journal/reading-photo'
import { createServerSupabase } from '@/lib/supabase/server'
import { BRAND } from '@/lib/brand'
import type { NatalChart } from '@/types/blueprint'

export const runtime = 'nodejs'
export const maxDuration = 120

function dateLabel(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T12:00:00Z`),
  )
}

/**
 * Kairos's read of a brought-in reading: the cards (from the photo) against
 * the member's chart, the sky of that day and their Blueprint week. Made once;
 * `?again=1` makes a fresh one.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isReadingImportEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const accessError = await requireActivePlannerAccess(userId)
  if (accessError) return accessError

  const { id } = await params
  const again = new URL(req.url).searchParams.get('again') === '1'
  const supabase = await createServerSupabase()

  const [{ data: entry, error: entryError }, { data: profile }] = await Promise.all([
    supabase
      .from('journal_entries')
      .select('id, title, entry_date, entry_source, imported_from, imported_conversation, imported_transcript, transit_context, kairos_read, tarot_cards, follow_up_about, follow_up_on, follow_up_outcome, follow_up_closed_at')
      .eq('id', id)
      .maybeSingle(),
    supabase.from('user_profiles').select('id, natal_chart').maybeSingle(),
  ])

  if (entryError) return NextResponse.json({ error: 'The reading could not be opened.' }, { status: 500 })
  if (!entry || !profile) return NextResponse.json({ error: 'Reading not found' }, { status: 404 })
  if (entry.entry_source !== 'reading_import') {
    return NextResponse.json({ error: 'This entry was not brought in as a reading.' }, { status: 400 })
  }
  if (entry.kairos_read && !again) {
    return NextResponse.json({ read: entry.kairos_read, cards: entry.tarot_cards ?? [], note: null })
  }

  const used = await getMonthlyUsage(profile.id, 'reading_import')
  if (used.messageCount >= KAIROS_READS_PER_MONTH) {
    return NextResponse.json(
      { error: `${BRAND.product} has read a lot of readings with you this month. It can read this one when the month turns.` },
      { status: 429 },
    )
  }

  const source = isReadingSource(entry.imported_from) ? entry.imported_from : 'other'
  const storedTurns = conversationTurnSchema.array().safeParse(entry.imported_conversation ?? [])
  const turns: ConversationTurn[] =
    storedTurns.success && storedTurns.data.length > 0
      ? storedTurns.data
      : cleanConversation(entry.imported_transcript ?? '').turns

  // The Blueprint for the year the reading happened in, and its week and month.
  const year = Number(entry.entry_date.slice(0, 4))
  const loaded = await loadBlueprintForYear(profile.id, year, false).catch(() => null)
  const week = loaded?.blueprint.weeks.find((w) => w.startDate <= entry.entry_date && entry.entry_date <= w.endDate) ?? null
  const month = loaded?.blueprint.months.find((m) => m.month === Number(entry.entry_date.slice(5, 7))) ?? null

  // The first photo, read straight from private storage.
  let photo: { data: Uint8Array; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' } | null = null
  const { data: attachment } = await supabase
    .from('journal_entry_attachments')
    .select('storage_path')
    .eq('journal_entry_id', id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (attachment) {
    const { data: blob, error: downloadError } = await supabase.storage.from(JOURNAL_PHOTO_BUCKET).download(attachment.storage_path)
    if (downloadError) console.error('[journal/reading] photo download failed:', downloadError.message)
    if (blob) {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const mediaType = sniffPhotoType(bytes)
      if (mediaType) photo = { data: bytes, mediaType }
    }
  }

  const label = dateLabel(entry.entry_date)
  const result = await generateKairosRead({
    source,
    photo,
    userPrompt: buildKairosReadUserPrompt({
      title: entry.title ?? '',
      dateLabel: label,
      natal: describeNatalChart((profile.natal_chart as unknown as NatalChart | null) ?? null),
      sky: describeDaySky(entry.transit_context, label),
      blueprint: describeBlueprintContext({ yearTheme: loaded?.blueprint.yearTheme ?? null, month, week }),
      conversation: describeConversation(turns, source),
      hasPhoto: Boolean(photo),
    }),
  })
  if (!result.success) return NextResponse.json({ error: result.error }, { status: 502 })

  await recordUsage({
    userId: profile.id,
    feature: 'reading_import',
    model: KAIROS_READ_MODEL,
    messages: 1,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
  })

  const cards = result.data.cards.map((card) => ({ name: card.name, reversed: card.reversed, position: card.position ?? null }))
  const { error: updateError } = await supabase
    .from('journal_entries')
    .update({
      kairos_read: result.data.read,
      kairos_read_at: new Date().toISOString(),
      tarot_cards: cards.length > 0 ? cards : null,
      // The cards join the body so Stelloquy's recall can find them.
      body: composeReadingBody({ title: entry.title ?? '', source, turns, cards, followUp: followUpFromRow(entry) }),
    })
    .eq('id', id)
  if (updateError) {
    console.error('[journal/reading] could not save the read:', updateError.message)
    return NextResponse.json({ error: `${BRAND.product} read it, but the read could not be saved. Please try again.` }, { status: 500 })
  }

  return NextResponse.json({ read: result.data.read, cards, note: result.data.note })
}
