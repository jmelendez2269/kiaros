import { FEATURE_TONE, K, Kicker, MoonGlyph } from '@/components/almanac'
import type { TodayContext } from '@/lib/today/get-today-context'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.year

interface Props {
  week: TodayContext['week']
  /** Date → start time of the first void-of-course Moon that day ("4:12am"). */
  voids?: Record<string, string>
  /** The next sabbat, from the almanac. */
  nextSabbat?: { name: string; daysUntil: number; dateLabel: string }
}

function rangeLabel(week: TodayContext['week']): string {
  if (week.length === 0) return ''
  const first = new Date(`${week[0].date}T12:00:00`)
  const last = new Date(`${week[week.length - 1].date}T12:00:00`)
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  return `${first.toLocaleDateString('en-US', opts)} — ${last.toLocaleDateString('en-US', opts)}`
}

// Compact descriptor of each day. Keep these short — they ride above the
// moon glyph in the cell. Lunar phase names compress for the strip.
function phaseHint(phase: TodayContext['week'][number]['moonPhase']): string {
  switch (phase) {
    case 'new':
      return 'seed'
    case 'waxing-crescent':
      return 'tend'
    case 'first-quarter':
      return 'commit'
    case 'waxing-gibbous':
      return 'refine'
    case 'full':
      return 'reveal'
    case 'waning-gibbous':
      return 'release'
    case 'last-quarter':
      return 'cull'
    case 'waning-crescent':
      return 'rest'
  }
}

export function WeekRibbon({ week, voids, nextSabbat }: Props) {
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
        <Kicker color={FEATURE_TONE.year}>The week ahead</Kicker>
        <div
          style={{
            fontFamily: K.fMono,
            fontVariantNumeric: 'tabular-nums',
            fontSize: 12.5,
            color: K.inkDim,
            letterSpacing: '0.01em',
          }}
        >
          {rangeLabel(week)}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8 }}>
        {week.map((day) => {
          const hot = day.moonPhase === 'full' || day.moonPhase === 'new'
          return (
            <div
              key={day.date}
              style={{
                border: `1px solid ${day.isToday ? ACCENT.base : K.line}`,
                background: day.isToday
                  ? `linear-gradient(180deg, ${ACCENT.base}28, ${K.bg3})`
                  : K.bg3,
                borderRadius: 10,
                padding: '10px 8px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <div
                style={{
                  fontFamily: K.fMono,
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: 11.5,
                  color: K.inkDim,
                  letterSpacing: '0.01em',
                }}
              >
                {day.shortLabel}
              </div>
              <div
                style={{
                  fontFamily: K.fSerif,
                  fontSize: 27,
                  color: day.isToday ? K.ink : K.inkDim,
                  lineHeight: 1,
                }}
              >
                {day.dayNumber}
              </div>
              <MoonGlyph
                phase={day.moonIllumination}
                size={16}
                color={hot ? ACCENT.hi : K.inkDim}
              />
              <div
                style={{
                  fontFamily: K.fBody,
                  fontSize: 12,
                  color: day.isToday ? ACCENT.hi : K.inkDim,
                  fontStyle: 'italic',
                }}
              >
                {day.isToday ? 'today' : phaseHint(day.moonPhase)}
              </div>
              {voids ? (
                <div
                  title={voids[day.date] ? `Moon void of course from ${voids[day.date]}` : undefined}
                  style={{
                    minHeight: 14,
                    fontFamily: K.fMono,
                    fontVariantNumeric: 'tabular-nums',
                    fontSize: 10.5,
                    color: K.ember,
                    letterSpacing: '0.01em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {voids[day.date] ? `void ${voids[day.date]}` : ''}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
      {nextSabbat ? (
        <div
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: `1px solid ${K.line}`,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            gap: '4px 10px',
          }}
        >
          <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, color: K.inkDim, letterSpacing: '0.01em' }}>
            Next sabbat
          </span>
          <span style={{ fontFamily: K.fSerif, fontSize: 18, color: K.ink }}>
            {nextSabbat.name}{' '}
            {nextSabbat.daysUntil === 0
              ? 'is today'
              : nextSabbat.daysUntil === 1
                ? 'tomorrow'
                : `in ${nextSabbat.daysUntil} days`}
          </span>
          <span style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 12, color: K.inkDim }}>
            {nextSabbat.dateLabel}
          </span>
        </div>
      ) : null}
    </div>
  )
}
