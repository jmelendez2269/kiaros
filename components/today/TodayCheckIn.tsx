'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { FEATURE_TONE, Frame, K, Kicker } from '@/components/almanac'
import { BRAND } from '@/lib/brand'
import { saveTodayCheckIn } from '@/app/(app)/today/actions'
import { CHECK_IN_MOODS, ENERGY_LEVELS, checkInSummary, energyLabel, type CheckIn } from '@/lib/today/check-in-options'

/** A gentle opening line for the journal from today's check-in. Nothing to explain or fix. */
function checkInPrompt(checkIn: CheckIn): string {
  const energy = energyLabel(checkIn.energy)?.toLowerCase()
  if (checkIn.mood && energy) return `Today feels ${checkIn.mood}, with ${energy} energy. What is sitting underneath it?`
  if (checkIn.mood) return `Today feels ${checkIn.mood}. What is sitting underneath it?`
  return `Energy feels ${energy} today. What is it asking for?`
}

const label = { fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim } as const

const BLUE = '#6798cb'
const MOOD_TONE = '#c1dcef'

function pill(active: boolean, tone: string) {
  return {
    fontFamily: K.fBody,
    fontSize: 13.5,
    minHeight: 44,
    padding: '0 16px',
    borderRadius: 999,
    border: `1px solid ${active ? tone : '#6e6d7c'}`,
    background: active ? tone : 'transparent',
    color: active ? 'hsl(var(--stone-950))' : K.ink,
    boxShadow: active ? `0 0 18px ${tone}66` : 'none',
    cursor: 'pointer',
  } as const
}

/**
 * Today's check-in: one energy level and one mood word, saved on tap. Tapping
 * the chosen one again clears it. It feeds look backs and Stelloquy; nothing
 * here is scored or counted.
 */
export function TodayCheckIn({ initial, rhythm = null, sharing = 'shared' }: { initial: CheckIn; /** Whether reviews and Stelloquy may use it. 'choosable' and 'private' link to Settings. */ sharing?: 'shared' | 'choosable' | 'private' | 'unknown'; /** What earlier check-ins say about today's moon phase. Shown only once today's is noted, so it never colours the answer. */ rhythm?: string | null }) {
  const [checkIn, setCheckIn] = useState<CheckIn>(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function save(next: CheckIn) {
    const previous = checkIn
    setCheckIn(next)
    setError(null)
    startTransition(async () => {
      const result = await saveTodayCheckIn(next)
      if (!result.ok) {
        setCheckIn(previous)
        setError(result.error)
      }
    })
  }

  const summary = checkInSummary(checkIn)

  return (
    <Frame
      tone="umber"
      padding={22}
      style={{ border: `1px solid ${BLUE}66`, background: `linear-gradient(to right, ${BLUE}1a, transparent 70%), ${K.bg2}` }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <Kicker color={FEATURE_TONE.today} opacity={1}>Check in</Kicker>
        <span role="status" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, letterSpacing: '0.01em', color: K.inkDim }}>
          {pending ? 'Saving…' : summary ? `Noted · ${summary}` : 'Saves as you tap'}
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 22, marginTop: 16 }}>
        <div role="group" aria-label="Energy">
          <div style={label}>Energy</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {ENERGY_LEVELS.map((level) => {
              const active = checkIn.energy === level.value
              return (
                <button key={level.value} type="button" aria-pressed={active} className="td-pill" style={pill(active, K.copper)}
                  onClick={() => save({ ...checkIn, energy: active ? null : level.value })}>
                  {level.label}
                </button>
              )
            })}
          </div>
        </div>

        <div role="group" aria-label="Mood">
          <div style={label}>Mood</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {CHECK_IN_MOODS.map((mood) => {
              const active = checkIn.mood === mood
              return (
                <button key={mood} type="button" aria-pressed={active} className="td-pill" style={pill(active, MOOD_TONE)}
                  onClick={() => save({ ...checkIn, mood: active ? null : mood })}>
                  {mood}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {summary ? (
        <Link href={`/journal?${new URLSearchParams({ prompt: checkInPrompt(checkIn) }).toString()}`}
          className="td-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 14, fontFamily: K.fBody, fontSize: 13, color: K.ink, textDecoration: 'none', padding: '6px 12px', borderRadius: 999, border: `1px solid ${FEATURE_TONE.journal}66`, background: `${FEATURE_TONE.journal}14` }}>
          Write a line about it <span aria-hidden>→</span>
        </Link>
      ) : null}

      {rhythm && summary ? (
        <p style={{ margin: '14px 0 0', paddingTop: 12, borderTop: `1px solid ${K.line}`, fontFamily: K.fSerif, fontSize: 15.5, lineHeight: 1.5, color: K.ink }}>
          {rhythm}{' '}
          <Link href="/insights/map" style={{ fontFamily: K.fBody, fontStyle: 'normal', fontSize: 12.5, color: K.copperHi, textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap' }}>
            Under each moon →
          </Link>
        </p>
      ) : null}

      {error ? (
        <p role="alert" style={{ margin: '12px 0 0', fontSize: 13, color: '#E8A0A0' }}>{error}</p>
      ) : (
        <p style={{ margin: '12px 0 0', fontSize: 12.5, lineHeight: 1.5, color: K.inkDim }}>
          Tap again to clear. {sharing === 'unknown' ? '' : sharing === 'private'
            ? `This check-in stays out of your reviews and ${BRAND.oracle}.`
            : `Your reviews and ${BRAND.oracle} can use this check-in.`}
          {sharing === 'choosable' || sharing === 'private' ? (
            <>{' '}<Link href="/settings#sharing" style={{ color: K.ink, textDecoration: 'underline', textUnderlineOffset: 3 }}>Change in Settings</Link></>
          ) : null}
        </p>
      )}
    </Frame>
  )
}
