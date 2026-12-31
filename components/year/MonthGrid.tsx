import Link from 'next/link'
import { K } from '@/components/almanac/tokens'
import { MoonGlyph } from '@/components/almanac/MoonGlyph'
import { PlanChecklist } from '@/components/plan/PlanChecklist'
import type { Tables } from '@/types/database'
import type { CurriculumSessionRow } from '@/types/curriculum'
import type { EnergyWindow } from '@/lib/planetary/energy-windows'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.year

/** A reading on the calendar: the day it happened, or the day the member expects to hear back. */
export interface CalendarReadingMark {
  id: string
  label: string
}

/** Readings belong to the Journal, so their marks wear its colour. */
const READING_TONE = FEATURE_ACCENT.journal

export interface DayEvent {
  /** Day-of-month, 1-indexed */
  day: number
  tag: string
  tone: string
}

interface Props {
  year: number
  /** 0..11 */
  month: number
  today: { year: number; month: number; day: number }
  events?: DayEvent[]
  /** Day-of-month (1-indexed) values for cells that have a journal entry */
  journalDays?: Set<number>
  planItemsByDay?: Map<number, Tables<'plan_items'>[]>
  curriculumByDay?: Map<number, CurriculumSessionRow[]>
  energyByDay?: Map<number, EnergyWindow>
  /** Day-of-month values the member checked in. */
  checkedInDays?: Set<number>
  /** Day-of-month to planets retrograde that day. */
  retrogradeByDay?: Map<number, string[]>
  /** Day-of-month to readings brought in that day. Absent when readings are off. */
  readingsByDay?: Map<number, CalendarReadingMark[]>
  /** Day-of-month to readings the member expects to hear back about that day. */
  hearBackByDay?: Map<number, CalendarReadingMark[]>
  /** Day-of-month to forecast topic titles covering that day. */
  forecastTitlesByDay?: Map<number, string[]>
}

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const ENERGY_TONE: Record<string, string> = {
  push: ACCENT.base,
  initiate: K.ember,
  reflect: K.plum,
  rest: K.sage,
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

export function MonthGrid({
  year,
  month,
  today,
  events = [],
  journalDays,
  planItemsByDay,
  curriculumByDay,
  energyByDay,
  checkedInDays,
  retrogradeByDay,
  readingsByDay,
  hearBackByDay,
  forecastTitlesByDay,
}: Props) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const days = daysInMonth(year, month)
  const cellCount = Math.ceil((offset + days) / 7) * 7
  const eventByDay = new Map(events.map((e) => [e.day, e]))

  return (
    <div className="cal-grid">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 1, marginBottom: 4 }}>
        {DOW.map((d, i) => (
          <div
            key={i}
            style={{
              fontFamily: K.fMono,
              fontVariantNumeric: 'tabular-nums',
              fontSize: 10.5,
              color: K.inkDim,
              letterSpacing: '0.01em',
              textAlign: 'center',
              padding: '4px 0',
            }}
          >
            {d}
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 1, background: K.line }}>
        {Array.from({ length: cellCount }).map((_, i) => {
          const d = i - offset + 1
          const valid = d >= 1 && d <= days
          const isToday = valid && today.year === year && today.month === month && today.day === d
          const phase = valid ? ((d - 1) / 29.5) % 1 : 0
          const event = valid ? eventByDay.get(d) : undefined
          const showMoon = valid && (d === 1 || d % 7 === 0)
          const hasJournal = valid && journalDays?.has(d) === true
          const checkedIn = valid && checkedInDays?.has(d) === true
          const retro = valid ? retrogradeByDay?.get(d) : undefined
          const readings = valid ? readingsByDay?.get(d) ?? [] : []
          const hearBacks = valid ? hearBackByDay?.get(d) ?? [] : []
          const forecastTitles = valid ? forecastTitlesByDay?.get(d) ?? [] : []
          const planItems = valid ? planItemsByDay?.get(d) ?? [] : []
          const curriculumSessions = valid ? curriculumByDay?.get(d) ?? [] : []
          const character = valid ? energyByDay?.get(d) : undefined
          const totalCount = planItems.length + curriculumSessions.length
          const doneCount =
            planItems.filter((item) => item.completed_at).length +
            curriculumSessions.filter((session) => session.status === 'done').length

          const cellStyle: React.CSSProperties = {
            background: !valid
              ? K.bg
              : isToday
                ? `linear-gradient(180deg, ${ACCENT.base}22, ${K.bg2})`
                : retro?.length
                  ? `linear-gradient(180deg, ${K.ember}1f, ${K.bg2})`
                  : K.bg2,
            padding: 7,
            position: 'relative',
            border: isToday ? `1px solid ${ACCENT.base}` : 'none',
            borderRadius: isToday ? 4 : 0,
          }

          if (!valid) return <div key={i} style={{ ...cellStyle, minHeight: 96 }} />

          const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
          return (
            <div
              key={i}
              className={`cal-cell flex min-h-[96px] flex-col lg:min-h-[170px]${isToday ? ' cal-today' : ''}`}
              style={{
                ...cellStyle,
                color: 'inherit',
                animationDelay: `${(i * 0.012).toFixed(3)}s`,
                ['--cal-glow' as string]: ACCENT.base,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Link
                  href={`/planner?date=${iso}`}
                  prefetch={false}
                  aria-label={`Open the day planner for ${iso}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors hover:bg-leather-500/15"
                  style={{
                    fontFamily: K.fSerif,
                    fontSize: 16,
                    color: isToday ? K.ink : K.inkDim,
                    lineHeight: 1,
                    textDecoration: 'none',
                  }}
                >
                  {d}
                </Link>
                <div className="flex items-center gap-1.5" style={{ minWidth: 0, overflow: 'hidden' }}>
                  {character ? (
                    <span
                      title={`${character.label}${character.reason ? ` · ${character.reason}` : ''}`}
                      aria-label={`${character.label} energy`}
                      className="inline-flex items-center gap-1"
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 999,
                          background: ENERGY_TONE[character.energyType] ?? K.inkSoft,
                        }}
                      />
                      <span
                        className="hidden xl:inline"
                        style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 9, color: K.inkDim }}
                      >
                        {character.label}
                      </span>
                    </span>
                  ) : null}
                  {showMoon ? <span className="cal-moon" style={{ display: 'inline-flex' }}><MoonGlyph phase={phase} size={11} color={ACCENT.hi} /></span> : null}
                </div>
              </div>
              {forecastTitles.length > 0 ? (
                <Link
                  href={`/planner?date=${iso}`}
                  prefetch={false}
                  title={forecastTitles.join(' · ')}
                  aria-label={`Forecast topics on ${iso}: ${forecastTitles.join(', ')}`}
                  style={{
                    marginTop: 6,
                    fontFamily: K.fMono,
                    fontSize: 9.5,
                    color: ACCENT.hi,
                    letterSpacing: '0.02em',
                    borderLeft: `2px solid ${ACCENT.base}`,
                    paddingLeft: 5,
                    lineHeight: 1.3,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    textDecoration: 'none',
                  }}
                >
                  {forecastTitles[0]}
                  {forecastTitles.length > 1 ? ` +${forecastTitles.length - 1}` : ''}
                </Link>
              ) : null}
              {event ? (
                <div
                  style={{
                    marginTop: 6,
                    fontFamily: K.fMono,
                    fontVariantNumeric: 'tabular-nums',
                    fontSize: 9.5,
                    color: event.tone,
                    letterSpacing: '0.04em',
                    borderLeft: `2px solid ${event.tone}`,
                    paddingLeft: 5,
                    lineHeight: 1.3,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {event.tag}
                </div>
              ) : null}
              {readings.length > 0 || hearBacks.length > 0 ? (
                <div style={{ marginTop: 6, display: 'grid', gap: 3, minWidth: 0 }}>
                  {readings.map((mark) => (
                    <Link
                      key={`r-${mark.id}`}
                      href={`/journal?entry=${mark.id}`}
                      prefetch={false}
                      title={`A reading: ${mark.label}`}
                      aria-label={`Open the reading: ${mark.label}`}
                      style={{
                        fontFamily: K.fMono,
                        fontVariantNumeric: 'tabular-nums',
                        fontSize: 9.5,
                        color: READING_TONE.hi,
                        letterSpacing: '0.02em',
                        borderLeft: `2px solid ${READING_TONE.base}`,
                        paddingLeft: 5,
                        lineHeight: 1.3,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        textDecoration: 'none',
                      }}
                    >
                      ✦ {mark.label}
                    </Link>
                  ))}
                  {hearBacks.map((mark) => (
                    <Link
                      key={`h-${mark.id}`}
                      href={`/journal?entry=${mark.id}`}
                      prefetch={false}
                      title={`Expecting to hear: ${mark.label}`}
                      aria-label={`Expecting to hear back: ${mark.label}`}
                      style={{
                        fontFamily: K.fMono,
                        fontVariantNumeric: 'tabular-nums',
                        fontSize: 9.5,
                        color: READING_TONE.hi,
                        letterSpacing: '0.02em',
                        borderLeft: `2px dashed ${READING_TONE.base}`,
                        paddingLeft: 5,
                        lineHeight: 1.3,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        textDecoration: 'none',
                        opacity: 0.85,
                      }}
                    >
                      ◌ {mark.label}
                    </Link>
                  ))}
                </div>
              ) : null}
              {checkedIn ? (
                <span
                  title="Checked in"
                  aria-label="Checked in this day"
                  style={{ position: "absolute", bottom: 10, right: 26, width: 7, height: 7, borderRadius: 999, background: ACCENT.base, boxShadow: `0 0 8px ${ACCENT.base}` }}
                />
              ) : null}
              {hasJournal ? (
                <Link
                  href={`/journal?date=${iso}`}
                  title="Read what you wrote"
                  aria-label={`Read what you wrote on ${iso}`}
                  className="cal-wrote grid place-items-center rounded-full transition-colors hover:bg-white/10"
                  style={{
                    position: 'absolute',
                    bottom: 1,
                    right: 2,
                    width: 24,
                    height: 24,
                    fontFamily: K.fSerif,
                    fontSize: 13,
                    lineHeight: 1,
                    color: K.starlight,
                    textDecoration: 'none',
                  }}
                >
                  ✎
                </Link>
              ) : null}
              <div className="mt-auto hidden border-t border-border/40 pt-2 lg:block">
                <PlanChecklist
                  key={`${iso}-${planItems.map((item) => item.id).join(',')}-${curriculumSessions
                    .map((session) => session.id)
                    .join(',')}`}
                  date={iso}
                  manualItems={planItems}
                  curriculumSessions={curriculumSessions}
                  variant="compact"
                />
              </div>
              {totalCount > 0 ? (
                <span
                  className="mt-auto lg:hidden"
                  aria-label={`${doneCount} of ${totalCount} planned items complete`}
                  style={{
                    fontFamily: K.fMono,
                    fontVariantNumeric: 'tabular-nums',
                    fontSize: 9.5,
                    color: doneCount === totalCount ? K.sage : K.inkDim,
                  }}
                >
                  {doneCount}/{totalCount} planned
                </span>
              ) : null}
            </div>
          )
        })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginTop: 10, fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: "0.01em", color: K.inkDim }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span aria-hidden="true" style={{ fontFamily: K.fSerif, color: K.starlight }}>✎</span>You wrote</span>
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: ACCENT.base }} />Checked in</span>
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span aria-hidden="true" style={{ width: 14, height: 10, borderRadius: 2, background: `${K.ember}33`, border: `1px solid ${K.ember}` }} />Retrograde</span>
        {readingsByDay ? (
          <>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span aria-hidden="true" style={{ color: READING_TONE.hi }}>✦</span>A reading</span>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span aria-hidden="true" style={{ color: READING_TONE.hi }}>◌</span>Expecting to hear back</span>
          </>
        ) : null}
      </div>
    </div>
  )
}
