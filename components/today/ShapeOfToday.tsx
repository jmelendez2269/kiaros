import Link from 'next/link'
import { FEATURE_TONE, K, Kicker } from '@/components/almanac'
import { patternHref, timesWritten, type HomePattern } from '@/lib/insights/home'
import type { ShapeOfToday, ShapeTone } from '@/lib/today/shape-of-today'

interface Props {
  shape: ShapeOfToday
  isoWeek: number
  dayOfYear: number
  /** Moon and retrograde skies overhead today that the member has written under before. */
  writtenUnder?: HomePattern[]
  previousMoonEntry?: { id: string; title: string | null; entry_date: string } | null
  moonSign?: string
}

const TONE_TO_COLOR: Record<ShapeTone['toneKey'], string> = {
  sage: K.sage,
  plum: K.plum,
  copper: K.copper,
  ember: K.ember,
  brick: K.brickHi,
}

function ToneCard({ tone }: { tone: ShapeTone }) {
  const color = TONE_TO_COLOR[tone.toneKey]
  return (
    <div
      style={{
        background: K.bg3,
        border: `1px solid ${color}44`,
        borderRadius: 10,
        padding: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ color, fontSize: 20, fontFamily: K.fSerif }}>{tone.glyph}</span>
        <span
          style={{
            fontFamily: K.fMono,
            fontWeight: 600,
            fontSize: 12.5,
            color: K.inkDim,
            letterSpacing: '0.01em',
          }}
        >
          {tone.label}
        </span>
      </div>
      <div
        style={{
          fontFamily: K.fSerif,
          fontSize: 25,
          color: K.ink,
          lineHeight: 1.05,
          marginTop: 2,
        }}
      >
        {tone.value}
      </div>
      <div style={{ fontFamily: K.fBody, fontSize: 13, color: K.inkDim, lineHeight: 1.4 }}>{tone.note}</div>
    </div>
  )
}

export function ShapeOfTodayCards({ shape, isoWeek, dayOfYear, writtenUnder = [], previousMoonEntry, moonSign }: Props) {
  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 12,
        }}
      >
        <Kicker color={FEATURE_TONE.today}>The shape of today</Kicker>
        <div
          style={{
            fontFamily: K.fMono,
            fontVariantNumeric: 'tabular-nums',
            fontSize: 12.5,
            color: K.inkDim,
            letterSpacing: '0.01em',
          }}
        >
          Week {String(isoWeek).padStart(2, '0')} · day {String(dayOfYear).padStart(3, '0')}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
        <ToneCard tone={shape.energy} />
        <ToneCard tone={shape.voice} />
        <ToneCard tone={shape.body} />
      </div>
      {writtenUnder.length ? (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${K.line}` }}>
          <div style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, color: K.inkDim, letterSpacing: '0.01em' }}>
            A sky you&rsquo;ve written under before
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'flex', flexWrap: 'wrap', gap: '6px 18px' }}>
            {writtenUnder.map((pattern) => (
              <li key={pattern.label} style={{ fontSize: 14, color: K.inkDim }}>
                <span aria-hidden style={{ fontFamily: K.fSerif, color: K.violetDim, marginRight: 6 }}>{pattern.glyph}</span>
                <Link href={patternHref(pattern.id)} style={{ fontFamily: K.fSerif, fontSize: 16, color: K.ink, textDecoration: 'underline', textDecorationColor: K.lineHi, textUnderlineOffset: 3 }}>
                  {pattern.label}
                </Link>
                {' · '}{timesWritten(pattern.entries)}
              </li>
            ))}
          </ul>
          {previousMoonEntry?.title && writtenUnder.some((p) => p.label === 'Moon in ' + moonSign) && (
            <Link
              href={'/journal?entry=' + previousMoonEntry.id}
              className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 hover:bg-white/10"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-xs" style={{ color: K.inkDim }}>
                  Moon in {moonSign} · Your journal · {new Date(previousMoonEntry.entry_date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
                </span>
                <span className="line-clamp-2 text-sm [overflow-wrap:anywhere]">{previousMoonEntry.title}</span>
              </span>
              <span className="text-sm" style={{ color: K.copperHi }}>Read entry</span>
            </Link>
          )}
        </div>
      ) : null}
    </div>
  )
}
