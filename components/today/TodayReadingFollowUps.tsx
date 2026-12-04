'use client'

import Link from 'next/link'
import { useState } from 'react'
import { FEATURE_TONE, Frame, K, Kicker } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { BRAND } from '@/lib/brand'
import { saveFollowUp } from '@/components/journal/ReadingFollowUp'
import { addDaysISO, FOLLOW_UP_OUTCOME_MAX, sourcePhrase, type ReadingSource } from '@/lib/journal/reading-import'

/** A reading belongs to the Journal, so the card wears its colour. */
const ACCENT = FEATURE_ACCENT.journal
/** "Not yet" asks again this many days later. */
const ASK_AGAIN_DAYS = 3

export type TodayFollowUp = {
  id: string
  title: string | null
  entryDate: string
  source: ReadingSource
  about: string | null
  on: string
}

function shortDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T12:00:00Z`),
  )
}

const buttonStyle: React.CSSProperties = {
  fontFamily: K.fMono,
  fontWeight: 600,
  fontSize: 13,
  letterSpacing: '0.01em',
  borderRadius: 10,
  padding: '8px 14px',
  cursor: 'pointer',
}

function FollowUpRow({ item, todayISO }: { item: TodayFollowUp; todayISO: string }) {
  const [writing, setWriting] = useState(false)
  const [outcome, setOutcome] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function run(body: Parameters<typeof saveFollowUp>[1], doneMessage: string) {
    setSaving(true)
    setError(null)
    try {
      await saveFollowUp(item.id, body)
      setDone(doneMessage)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That could not be saved just now.')
    } finally {
      setSaving(false)
    }
  }

  const what = item.title?.trim() || 'a reading'
  const from = item.source === 'other' ? '' : ` with ${sourcePhrase(item.source)}`

  if (done) {
    return (
      <p style={{ marginTop: 10, fontFamily: K.fSerif, fontSize: 16, color: K.inkDim, lineHeight: 1.5 }} role="status">
        {done}{' '}
        <Link href={`/journal?entry=${item.id}`} style={{ color: ACCENT.hi, textDecoration: 'none' }}>
          Open the reading →
        </Link>
      </p>
    )
  }

  return (
    <div style={{ marginTop: 10 }}>
      <p style={{ fontFamily: K.fSerif, fontSize: 17, color: K.ink, lineHeight: 1.5 }}>
        On {shortDate(item.entryDate)} you brought in {item.title?.trim() ? <>&ldquo;{what}&rdquo;</> : what}
        {from}.{' '}
        {item.about ? <>You were waiting to hear: {item.about}.</> : 'You were waiting to hear back.'}{' '}
        <span style={{ color: K.inkDim }}>Have you?</span>
      </p>

      {writing ? (
        <form
          style={{ marginTop: 12, display: 'grid', gap: 10 }}
          onSubmit={(event) => {
            event.preventDefault()
            void run({ action: 'close', outcome: outcome.trim() || null }, 'Kept with the reading.')
          }}
        >
          <label>
            <span className="sr-only">What happened?</span>
            <textarea
              value={outcome}
              onChange={(event) => setOutcome(event.target.value)}
              rows={3}
              maxLength={FOLLOW_UP_OUTCOME_MAX}
              placeholder="What happened? In your own words."
              className="w-full resize-y rounded-xl border border-border/80 bg-stone-950/80 px-4 py-3 text-sm leading-7 text-bone placeholder:text-bone-muted/40 focus:outline-none focus:ring-1 focus:ring-leather-300"
            />
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="submit"
              disabled={saving || !outcome.trim()}
              style={{ ...buttonStyle, background: ACCENT.base, color: K.bg, border: 'none', opacity: saving || !outcome.trim() ? 0.6 : 1 }}
            >
              {saving ? 'Saving…' : 'Keep it with the reading'}
            </button>
            <button
              type="button"
              onClick={() => setWriting(false)}
              style={{ ...buttonStyle, background: 'transparent', color: K.inkDim, border: `1px solid ${K.line}` }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            onClick={() => setWriting(true)}
            style={{ ...buttonStyle, background: ACCENT.base, color: K.bg, border: 'none' }}
          >
            I&rsquo;ve heard
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void run(
                { action: 'snooze', on: addDaysISO(todayISO, ASK_AGAIN_DAYS) },
                `Not yet, then. ${BRAND.product} will ask again on ${shortDate(addDaysISO(todayISO, ASK_AGAIN_DAYS))}.`,
              )
            }
            style={{ ...buttonStyle, background: 'transparent', color: ACCENT.hi, border: `1px solid ${ACCENT.base}66` }}
          >
            Not yet
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void run({ action: 'close', outcome: null }, 'Let go. It stays with the reading.')}
            style={{ ...buttonStyle, background: 'transparent', color: K.inkDim, border: `1px solid ${K.line}` }}
          >
            Let it go
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" style={{ marginTop: 8, fontSize: 13, color: '#fca5a5' }}>
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Readings whose "when do you expect to hear back?" day has come. */
export function TodayReadingFollowUps({ items, todayISO }: { items: TodayFollowUp[]; todayISO: string }) {
  if (items.length === 0) return null
  return (
    <Frame tone="umber" padding={22} feature="journal">
      <Kicker color={FEATURE_TONE.journal} opacity={1}>
        {items.length === 1 ? 'A reading you were waiting on' : 'Readings you were waiting on'}
      </Kicker>
      {items.map((item) => (
        <FollowUpRow key={item.id} item={item} todayISO={todayISO} />
      ))}
    </Frame>
  )
}
