import Link from 'next/link'
import { FEATURE_TONE, K, Kicker, MoonGlyph } from '@/components/almanac'
import { patternHref } from '@/lib/insights/home'
import { writtenUnderLine, type SkyStamp } from '@/lib/journal/sky-stamp'

const mono = { fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, letterSpacing: '0.01em' }

/** The sky above the entry, and a note when it is one the member has written under before. Names and counts only. */
export function JournalSkyStamp({ stamp, dateLabel, checkIn = null, offerCheckIn = false }: {
  stamp: SkyStamp
  dateLabel: string
  /** The day's check-in, e.g. "Even · tender". The entry carries its mood once saved. */
  checkIn?: string | null
  /** Today, with no check-in yet: a quiet way to make one. */
  offerCheckIn?: boolean
}) {
  const note = stamp.writtenUnder
  return (
    <div className="space-y-3">
      <div style={{ ...mono, color: K.inkDim, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <span className="jr-moon" style={{ display: 'inline-flex' }}><MoonGlyph phase={stamp.moonGlyphPhase} size={18} /></span>
        <span>
          {stamp.moonPhase} · Moon in {stamp.moonSign}
          {stamp.retrogrades.length ? ` · ${stamp.retrogrades.join(', ')} retrograde` : ''}
        </span>
        <span style={{ marginLeft: 'auto' }}>{dateLabel}</span>
      </div>
      {checkIn ? (
        <div style={{ ...mono, color: K.inkDim, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: FEATURE_TONE.today, boxShadow: `0 0 8px ${FEATURE_TONE.today}` }} />
          <span>Checked in · <span style={{ color: K.ink }}>{checkIn}</span></span>
          <span style={{ fontWeight: 500, opacity: 0.8 }}>· this entry will carry it</span>
        </div>
      ) : offerCheckIn ? (
        <Link href="/today" style={{ ...mono, color: K.inkDim, textDecoration: 'underline', textUnderlineOffset: 3, width: 'fit-content' }}>
          No check-in yet today · two taps on Today →
        </Link>
      ) : null}
      {note ? (
        <div className="jr-note" style={{ borderRadius: 12, background: `radial-gradient(80% 120% at 0% 0%, ${K.violetDim}1f, transparent 65%), ${K.bg3}`, border: `1px solid ${K.violetDim}44`, padding: '14px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <span aria-hidden="true" className="grid place-items-center rounded-full" style={{ width: 34, height: 34, flex: 'none', fontFamily: K.fSerif, fontSize: 16, color: K.violetDim, background: `radial-gradient(circle, ${K.violetDim}2e, transparent 70%)`, border: `1px solid ${K.violetDim}55` }}>{note.glyph}</span>
          <span style={{ flex: '1 1 240px', fontSize: 14, lineHeight: 1.55, color: K.ink }}>{writtenUnderLine(note)}</span>
          <Link href={patternHref(note.id)} style={{ ...mono, color: K.copperHi, textDecoration: 'none' }}>See the pattern →</Link>
        </div>
      ) : null}
    </div>
  )
}

export function JournalHeaderKicker() {
  return <Kicker color={K.stelloBlueSoft}>Journal</Kicker>
}
