import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { isReadingImportEnabled } from '@/lib/feature-flags'
import { followUpFromRow, READING_BODY_COLUMNS, readingBodyFromRow } from '@/lib/journal/reading-follow-up'
import {
  addDaysISO,
  FOLLOW_UP_ABOUT_MAX,
  FOLLOW_UP_MAX_DAYS,
  FOLLOW_UP_OUTCOME_MAX,
  type ReadingFollowUp,
} from '@/lib/journal/reading-import'
import { createServerSupabase } from '@/lib/supabase/server'

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a day')
const aboutSchema = z
  .string()
  .trim()
  .max(FOLLOW_UP_ABOUT_MAX, `Keep it under ${FOLLOW_UP_ABOUT_MAX} characters`)
  .nullable()
  .transform((value) => value || null)

const bodySchema = z.discriminatedUnion('action', [
  // Waiting on something: what, and roughly when.
  z.object({ action: z.literal('set'), about: aboutSchema, on: dateSchema }),
  // "Not yet": ask again on another day.
  z.object({ action: z.literal('snooze'), on: dateSchema }),
  // Heard back (with what happened, in their words), or let it go (no words).
  z.object({
    action: z.literal('close'),
    outcome: z
      .string()
      .trim()
      .max(FOLLOW_UP_OUTCOME_MAX, `Keep it under ${FOLLOW_UP_OUTCOME_MAX.toLocaleString('en-US')} characters`)
      .nullable()
      .transform((value) => value || null),
  }),
  // Not waiting on anything after all.
  z.object({ action: z.literal('clear') }),
])

/**
 * What a member is waiting to hear about after a reading. Today asks on the
 * day they gave; what they answer is kept with the reading in their words.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isReadingImportEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'That could not be saved.' }, { status: 400 })
  }
  const input = parsed.data

  const { id } = await params
  const supabase = await createServerSupabase()
  const { data: entry, error: entryError } = await supabase
    .from('journal_entries')
    .select(READING_BODY_COLUMNS)
    .eq('id', id)
    .maybeSingle()
  if (entryError) return NextResponse.json({ error: 'The reading could not be opened.' }, { status: 500 })
  if (!entry) return NextResponse.json({ error: 'Reading not found' }, { status: 404 })
  if (entry.entry_source !== 'reading_import') {
    return NextResponse.json({ error: 'This entry was not brought in as a reading.' }, { status: 400 })
  }

  if (input.action === 'set' || input.action === 'snooze') {
    const latest = addDaysISO(new Date().toISOString().slice(0, 10), FOLLOW_UP_MAX_DAYS)
    if (input.on < entry.entry_date) {
      return NextResponse.json({ error: 'Choose a day on or after the reading.' }, { status: 400 })
    }
    if (input.on > latest) {
      return NextResponse.json({ error: 'Choose a day within the next year.' }, { status: 400 })
    }
  }

  const current = followUpFromRow(entry)
  let next: ReadingFollowUp | null
  switch (input.action) {
    case 'set':
      next = { about: input.about, on: input.on, outcome: null, closedAt: null }
      break
    case 'snooze':
      if (!current || current.closedAt) {
        return NextResponse.json({ error: 'This reading is not waiting on anything.' }, { status: 400 })
      }
      next = { ...current, on: input.on }
      break
    case 'close':
      next = {
        about: current?.about ?? null,
        on: current?.on ?? null,
        outcome: input.outcome,
        closedAt: new Date().toISOString(),
      }
      break
    case 'clear':
      next = null
  }

  const { error: updateError } = await supabase
    .from('journal_entries')
    .update({
      follow_up_about: next?.about ?? null,
      follow_up_on: next?.on ?? null,
      follow_up_outcome: next?.outcome ?? null,
      follow_up_closed_at: next?.closedAt ?? null,
      // What they are waiting on, and what came of it, join the body: that is
      // what reflections and Stelloquy's recall read.
      body: readingBodyFromRow(entry, next),
    })
    .eq('id', id)
  if (updateError) {
    console.error('[journal/follow-up] could not save:', updateError.message)
    return NextResponse.json({ error: 'That could not be saved just now. Please try again.' }, { status: 500 })
  }

  return NextResponse.json({ followUp: next })
}
