'use client'

import Link from 'next/link'
import { MonthContext } from './MonthContext'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { K, Kicker } from '@/components/almanac'
import { usePeriodReview } from '@/components/period-review/PeriodReviewProvider'
import {
  dayOfYear,
  daysInYear,
  monthName,
  packRows,
  shortDay,
  skyForMonth,
  weekRangeLabel,
  weekReflectionHref,
  weeksForMonth,
  type ReviewState,
  type TimelineMonth,
  type TimelineSkyEvent,
  type TimelineWeek,
  type YearTimeline,
} from '@/lib/reviews/year-timeline'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { Stars } from '@/components/insights/HomeParts'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

type View = 'year' | 'list' | 'sky'
const VIEW_KEY = 'kairos-reviews-view'
const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'year', label: 'Year' },
  { id: 'list', label: 'Month by month' },
  { id: 'sky', label: 'Sky cycles' },
]
/** How many look backs the waiting strip shows before "Show all". */
const WAITING_SHOWN = 3
/** Rows of transits to your chart drawn on the year line before "Show all". */
const PERSONAL_ROWS_SHOWN = 4

const VIOLET = ACCENT.base, VIOLET_HI = ACCENT.hi, RETRO = '#c1dcef', INK_SOFT = '#6e6d7c'

const mono = (size = 10, color: string = K.inkDim): CSSProperties => ({
  fontFamily: K.fMono, fontWeight: 600, fontSize: size, letterSpacing: '0.01em', color,
})

function stateLabel(state: ReviewState, closesOn: string): string {
  if (state === 'read') return 'Read'
  if (state === 'ready') return 'Ready to read'
  if (state === 'open') return `Closes ${closesOn}`
  return 'Not yet'
}

/**
 * Reviews, one year at a time. What is waiting to be read sits on top; below it
 * three tabs: Year (the whole year on one line with the sky underneath), Month
 * by month (a spine, one quarter open at a time) and Sky cycles.
 */
export function ReviewsTimeline({ timeline, initialMonth, skyCycles }: {
  timeline: YearTimeline
  /** 1..12: the month to open on. */
  initialMonth?: number
  /** This year's sky cycles, rendered on the server. */
  skyCycles?: ReactNode
}) {
  const router = useRouter()
  const { openPeriodReview, statusNonce } = usePeriodReview()
  const [view, setView] = useState<View>('year')
  const firstNonce = useRef(statusNonce)

  // Phones start on the list; a member's own choice wins after that.
  useEffect(() => {
    let saved: string | null = null
    try { saved = window.localStorage.getItem(VIEW_KEY) } catch {}
    if (saved === 'year' || saved === 'list' || (saved === 'sky' && skyCycles)) setView(saved)
    else if (window.matchMedia('(max-width: 767px)').matches) setView('list')
  }, [skyCycles])
  // A look back written or opened in the modal changes which months are read.
  useEffect(() => {
    if (statusNonce !== firstNonce.current) router.refresh()
  }, [statusNonce, router])

  function choose(next: View) {
    setView(next)
    try { window.localStorage.setItem(VIEW_KEY, next) } catch {}
  }
  const openMonth = (m: TimelineMonth) => { if (m.state === 'read' || m.state === 'ready') openPeriodReview('month', timeline.year, m.index) }
  const openQuarter = (index: number) => openPeriodReview('quarter', timeline.year, index)
  const views = skyCycles ? VIEWS : VIEWS.filter(v => v.id !== 'sky')

  return (
    <div className="grid gap-5">
      <WaitingStrip timeline={timeline} openMonth={openMonth} openQuarter={openQuarter} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="View" className="flex gap-1 overflow-x-auto rounded-full p-1" style={{ background: K.bg3, border: `1px solid ${K.line}` }}>
          {views.map(v => (
            <button key={v.id} type="button" role="tab" aria-selected={view === v.id} onClick={() => choose(v.id)}
              className="whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition"
              style={{ background: view === v.id ? `${ACCENT.base}22` : 'transparent', color: view === v.id ? K.ink : K.inkDim, boxShadow: view === v.id ? `inset 0 0 0 1px ${ACCENT.base}55` : 'none' }}>
              {v.label}
            </button>
          ))}
        </div>
        {timeline.years.length > 1 ? (
          <nav aria-label="Year" className="flex gap-1 rounded-full p-1" style={{ background: K.bg3, border: `1px solid ${K.line}` }}>
            {timeline.years.map(y => (
              <Link key={y} href={`/reviews?year=${y}`} aria-current={y === timeline.year ? 'page' : undefined}
                className="rounded-full px-4 py-1.5 text-sm"
                style={{ background: y === timeline.year ? `${ACCENT.base}22` : 'transparent', color: y === timeline.year ? K.ink : K.inkDim, boxShadow: y === timeline.year ? `inset 0 0 0 1px ${ACCENT.base}55` : 'none' }}>
                {y}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
      {view === 'year' ? <YearView timeline={timeline} openMonth={openMonth} openQuarter={openQuarter} initialMonth={initialMonth} />
        : view === 'list' ? <ListView timeline={timeline} openMonth={openMonth} openQuarter={openQuarter} initialMonth={initialMonth} />
        : (
          <section aria-label="Sky cycles" className="rounded-2xl p-5 sm:p-6" style={{ background: K.bg2, border: `1px solid ${K.line}` }}>
            {skyCycles}
          </section>
        )}
    </div>
  )
}

type WaitingItem = { key: string; title: string; sub: string; order: string; onOpen?: () => void; href?: string }

/** Everything ready to read, newest first, at the top of the page in every view. */
function WaitingStrip({ timeline, openMonth, openQuarter }: Omit<ViewProps, 'initialMonth'>) {
  const { year, today, months, quarters, weeks, unwrapped } = timeline
  const [all, setAll] = useState(false)
  const isThisYear = today.slice(0, 4) === String(year)
  // The week that most recently closed, while it is still the latest one.
  const lastWeek = [...weeks].reverse().find(w => w.state === 'read' || w.state === 'ready')
  const ended = months.some(m => m.state === 'read' || m.state === 'ready')
  const items: WaitingItem[] = [
    ...(unwrapped.state === 'ready' ? [{ key: 'unwrapped', title: `${year} Unwrapped`, sub: 'January through November, gathered into one story.', order: '~', href: '/year/unwrapped' }] : []),
    ...months.filter(m => m.state === 'ready').map(m => ({ key: `m${m.index}`, title: monthName(m.index), sub: m.line, order: m.end, onOpen: () => openMonth(m) })),
    ...quarters.filter(q => q.state === 'ready').map(q => ({ key: `q${q.index}`, title: `Q${q.index} · ${monthName(q.index * 3 - 2)} to ${monthName(q.index * 3)}`, sub: 'Three months together', order: q.end + 'z', onOpen: () => openQuarter(q.index) })),
    ...(isThisYear && lastWeek ? [{ key: `w${lastWeek.start}`, title: `Last week · ${weekRangeLabel(lastWeek)}`, sub: lastWeek.line ?? 'The sky you moved through, and whatever you shared.', order: lastWeek.end, href: weekReflectionHref(lastWeek) }] : []),
  ].sort((a, b) => b.order.localeCompare(a.order))
  const shown = all ? items : items.slice(0, WAITING_SHOWN)
  const cta = 'ih-cta inline-flex flex-none items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm'
  const ctaStyle: CSSProperties = { color: K.ink, background: `${ACCENT.base}14`, border: `1px solid ${ACCENT.base}44` }

  return (
    <section aria-labelledby="waiting-h" className="ih-card relative overflow-hidden rounded-2xl p-4 sm:p-5"
      style={{ background: `radial-gradient(70% 90% at 0% 0%, ${ACCENT.base}12, transparent 65%), ${K.bg2}`, border: `1px solid ${ACCENT.base}2a`, ['--ih-glow' as string]: `${ACCENT.base}44` }}>
      <Stars seed={67} count={14} />
      <div className="relative flex items-baseline justify-between gap-3">
        <h2 id="waiting-h" style={{ margin: 0, fontFamily: K.fSerif, fontSize: 22, fontWeight: 500 }}>Waiting for you</h2>
        <span style={mono(9.5)}>{items.length ? `${items.length} to read` : 'All read'}</span>
      </div>
      {items.length ? (
        <ul className="relative mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
          {shown.map((w, i) => (
            <li key={w.key} className="ih-item rv-row flex items-center gap-3 rounded-xl px-3 py-2.5" style={{ animationDelay: `${(0.1 + i * 0.05).toFixed(2)}s`, background: `hsl(var(--stone-950) / 0.4)`, border: `1px solid ${K.line}` }}>
              <span aria-hidden className="rv-pulse-dot flex-none rounded-full" style={{ width: 9, height: 9, background: VIOLET, boxShadow: `0 0 10px ${VIOLET}` }} />
              <div className="min-w-0 flex-1">
                <div className="truncate" style={{ fontSize: 15 }}>{w.title}</div>
                <div className="line-clamp-1" style={{ fontSize: 12.5, color: K.inkDim, marginTop: 1 }} title={w.sub}>{w.sub}</div>
              </div>
              {w.href
                ? <Link href={w.href} className={cta} style={ctaStyle}>Read <span aria-hidden className="ih-arrow">→</span></Link>
                : <button type="button" onClick={w.onOpen} className={cta} style={ctaStyle}>Read <span aria-hidden className="ih-arrow">→</span></button>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="relative" style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.6, color: K.inkDim }}>
          {ended ? 'You have opened every look back that is ready. New ones arrive as each week and month ends.' : 'Your first look back arrives when your first month ends.'}
        </p>
      )}
      {items.length > WAITING_SHOWN ? (
        <button type="button" onClick={() => setAll(v => !v)} className="relative mt-3 text-sm" style={{ color: VIOLET_HI }} aria-expanded={all}>
          {all ? 'Show fewer' : `Show all ${items.length}`}
        </button>
      ) : null}
    </section>
  )
}

type ViewProps = { timeline: YearTimeline; openMonth: (m: TimelineMonth) => void; openQuarter: (index: number) => void; initialMonth?: number }

/* ───────────────────────── Year view: the sky river ───────────────────────── */

const W = 1032, R = 916

function YearView({ timeline, openMonth, openQuarter, initialMonth }: ViewProps) {
  const { year, today, months, quarters, weeks, sky } = timeline
  const ended = months.filter(m => m.state === 'read' || m.state === 'ready')
  const [allTransits, setAllTransits] = useState(false)
  const [selected, setSelected] = useState<number>(initialMonth ?? ended.at(-1)?.index ?? months.find(m => m.state === 'open')?.index ?? 1)
  const length = daysInYear(year)
  const x = (date: string) => ((Math.min(Math.max(dayOfYear(date), 1), length + 1) - 1) / length) * R
  const clampStart = (d: string) => (d < `${year}-01-01` ? `${year}-01-01` : d)
  const clampEnd = (d: string) => (d > `${year}-12-31` ? `${year}-12-31` : d)

  const retro = sky.filter(e => e.kind === 'retrograde')
  const points = sky.filter(e => e.kind === 'eclipse' || e.kind === 'ingress')
  const allPersonal = sky.filter(e => e.kind === 'personal_transit')
  const retroRows = packRows(retro.map(e => ({ id: e.id, start: clampStart(e.start), end: clampEnd(e.end) })), 6)
  const personalRows = packRows(allPersonal.map(e => ({ id: e.id, start: clampStart(e.start), end: clampEnd(e.end) })), 40)
  // Many slow transits stack into many rows; draw the first few unless asked.
  const personal = allTransits ? allPersonal : allPersonal.filter(e => personalRows[e.id] < PERSONAL_ROWS_SHOWN)
  const hiddenTransits = allPersonal.length - personal.length
  const retroCount = Math.max(1, ...Object.values(retroRows).map(r => r + 1))
  const personalCount = Math.max(0, ...personal.map(e => personalRows[e.id] + 1))

  const RETRO_ROW = 26
  const SKY_TOP = 196, RETRO_Y = 226, POINT_Y = RETRO_Y + retroCount * RETRO_ROW + 14, PERSONAL_Y = POINT_Y + 48
  const H = PERSONAL_Y + personalCount * 32 + 34
  const isThisYear = today.slice(0, 4) === String(year)
  const todayX = isThisYear ? x(today) : null

  const sel = months[selected - 1]
  const selSky = skyForMonth(sky, sel, false)

  const onKey = (m: TimelineMonth) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(m.index) } }

  return (
    <>
      <section aria-label={`${year} at a glance`} className="rv-river ih-card relative overflow-hidden rounded-2xl p-4 sm:p-6"
        style={{ background: `radial-gradient(60% 80% at 0% 0%, ${ACCENT.base}12, transparent 65%), radial-gradient(50% 70% at 100% 100%, ${ACCENT.deeper}14, transparent 70%), ${K.bg2}`, border: `1px solid ${ACCENT.base}2a`, ['--ih-glow' as string]: `${ACCENT.base}44` }}>
        <Stars seed={61} count={34} />
        <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3">
          <ul className="flex flex-wrap gap-x-4 gap-y-1" style={{ ...mono(9.5), listStyle: 'none', padding: 0, margin: 0 }}>
            <li><Dot fill={VIOLET} /> Ready</li>
            <li><Dot ring={VIOLET} /> Read</li>
            <li><Dot fill={RETRO} /> Retrograde</li>
            <li><span aria-hidden style={{ display: 'inline-block', width: 7, height: 7, background: K.ember, transform: 'rotate(45deg)', marginRight: 6 }} />Eclipse</li>
            <li><span aria-hidden style={{ display: 'inline-block', width: 14, height: 4, borderRadius: 2, background: ACCENT.deep, marginRight: 6, verticalAlign: 'middle' }} />Transit to your chart</li>
          </ul>
          <span className="flex items-center gap-3">
            {hiddenTransits > 0 || allTransits ? (
              <button type="button" onClick={() => setAllTransits(v => !v)} aria-expanded={allTransits} style={{ ...mono(9.5, VIOLET_HI), background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                {allTransits ? 'Fewer transits' : `+${hiddenTransits} more ${hiddenTransits === 1 ? 'transit' : 'transits'}`}
              </button>
            ) : null}
            {isThisYear ? <span style={mono(9.5)}>Day {dayOfYear(today)} of {length}</span> : null}
          </span>
        </div>
        <div className="relative overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ minWidth: 720, display: 'block' }} role="img"
            aria-label={`Timeline of ${year}: month and quarter reviews, the sky, and Unwrapped at the end of the year`}>
            <defs>
              <filter id="rv-glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3" /></filter>
              <linearGradient id="rv-retro" x1="0" x2="1"><stop offset="0%" stopColor={RETRO} stopOpacity={0.55} /><stop offset="50%" stopColor={RETRO} stopOpacity={0.95} /><stop offset="100%" stopColor={RETRO} stopOpacity={0.55} /></linearGradient>
            </defs>
            {/* Quarter bands */}
            {quarters.map(q => {
              const x0 = x(q.start), x1 = x(q.end) + R / length
              const ready = q.state === 'ready'
              const clickable = q.state === 'read' || ready
              return (
                <g key={q.index} onClick={clickable ? () => openQuarter(q.index) : undefined} style={{ cursor: clickable ? 'pointer' : 'default' }}>
                  <rect x={x0 + 2} y={0} width={x1 - x0 - 4} height={34} rx={8}
                    fill={ready ? `${ACCENT.base}22` : K.bg3} stroke={ready ? `${ACCENT.base}88` : K.line} strokeDasharray={q.state === 'open' ? '4 4' : undefined} />
                  <text x={x0 + 16} y={22} fill={K.ink} fontSize={14} fontFamily={K.fSerif}>Q{q.index}</text>
                  <text x={x1 - 14} y={21} fill={ready ? VIOLET_HI : K.inkDim} fontSize={9.5} textAnchor="end" fontFamily={K.fMono}>
                    {stateLabel(q.state, shortDay(q.end))}
                  </text>
                </g>
              )
            })}
            {/* Months */}
            {months.map(m => {
              const x0 = x(m.start), x1 = x(m.end) + R / length, cx = (x0 + x1) / 2
              const isSel = m.index === selected
              return (
                <g key={m.index} role="button" tabIndex={0} aria-label={`${monthName(m.index)}: ${stateLabel(m.state, shortDay(m.end))}, ${m.daysWritten} days written`}
                  aria-pressed={isSel} onClick={() => setSelected(m.index)} onKeyDown={onKey(m)} style={{ cursor: 'pointer', outline: 'none' }}>
                  <rect x={x0 + 3} y={48} width={x1 - x0 - 6} height={H - 70} rx={10}
                    fill={isSel ? `${ACCENT.base}0d` : 'transparent'} stroke={isSel ? `${ACCENT.base}55` : 'transparent'} />
                  {m.index > 1 ? <line x1={x0} y1={52} x2={x0} y2={H - 26} stroke="hsl(var(--bone) / 0.06)" /> : null}
                  <text x={cx} y={66} fill={m.state === 'future' ? INK_SOFT : K.inkDim} fontSize={10} textAnchor="middle" fontFamily={K.fMono}>
                    {monthName(m.index).slice(0, 3)}
                  </text>
                  {m.state === 'ready' ? (<><circle className="rv-pulse" cx={cx} cy={96} r={13} fill="none" stroke={VIOLET} strokeWidth={1.2} /><circle cx={cx} cy={96} r={11} fill={VIOLET} opacity={0.5} filter="url(#rv-glow)" /><circle cx={cx} cy={96} r={7} fill={VIOLET} /><circle cx={cx} cy={96} r={2.6} fill="#ffffff" /></>)
                    : m.state === 'read' ? <><circle cx={cx} cy={96} r={9} fill={VIOLET} opacity={0.18} filter="url(#rv-glow)" /><circle cx={cx} cy={96} r={7} fill={K.bg} stroke={VIOLET} strokeWidth={1.4} /></>
                    : m.state === 'open' ? <circle cx={cx} cy={96} r={7} fill="none" stroke={K.inkDim} strokeDasharray="2 2.5" />
                    : <circle cx={cx} cy={96} r={3} fill={INK_SOFT} />}
                  {Array.from({ length: Math.min(m.daysWritten, 31) }, (_, k) => (
                    <rect key={k} className="rv-day" x={cx - 9 + (k % 4) * 5} y={122 + Math.floor(k / 4) * 6} width={3} height={3} rx={0.6} fill="#7aa8d8" opacity={0.85}
                      style={{ animationDelay: `${(0.3 + m.index * 0.05 + k * 0.012).toFixed(3)}s` }} />
                  ))}
                </g>
              )
            })}
            {/* The sky */}
            <line x1={0} y1={SKY_TOP} x2={R} y2={SKY_TOP} stroke={K.line} />
            <text x={0} y={SKY_TOP - 6} fill={K.inkDim} fontSize={9.5} fontFamily={K.fMono}>The sky</text>
            {retro.map(e => {
              const y = RETRO_Y + retroRows[e.id] * RETRO_ROW, x0 = x(clampStart(e.start)), w = Math.max(6, x(clampEnd(e.end)) - x0)
              return (
                <g key={e.id}>
                  <title>{`${e.title}, ${e.subtitle}`}</title>
                  <rect className="rv-unfurl" x={x0} y={y - 4} width={w} height={8} rx={4} fill="url(#rv-retro)" style={{ animationDelay: `${(0.4 + x0 / R * 0.6).toFixed(2)}s` }} />
                  {w > 44 ? <text x={x0} y={y - 8} fill={RETRO} fontSize={10.5}>{e.title.replace(' retrograde', ' ℞')}</text> : null}
                </g>
              )
            })}
            {points.map(e => {
              const cx = x(clampStart(e.start))
              return e.kind === 'eclipse' ? (
                <g key={e.id}><title>{`${e.title}, ${e.subtitle}`}</title>
                  <circle className="ih-breathe" cx={cx} cy={POINT_Y} r={9} fill={K.ember} opacity={0.35} filter="url(#rv-glow)" />
                  <rect x={cx - 5} y={POINT_Y - 5} width={10} height={10} fill={K.ember} transform={`rotate(45 ${cx} ${POINT_Y})`} /></g>
              ) : (
                <g key={e.id}><title>{`${e.title}, ${e.subtitle}`}</title>
                  <line x1={cx} y1={POINT_Y - 10} x2={cx} y2={POINT_Y + 10} stroke={K.inkDim} strokeWidth={1.2} />
                  <circle cx={cx} cy={POINT_Y - 12} r={2} fill={K.inkDim} />
                  <text x={cx + 5} y={POINT_Y + 22} fill={K.inkDim} fontSize={10.5}>{e.glyph} {e.title.replace(/^(\w+) (enters|steps back into) /, '')}</text></g>
              )
            })}
            {personal.map(e => {
              const y = PERSONAL_Y + personalRows[e.id] * 32, x0 = x(clampStart(e.start)), w = Math.max(10, x(clampEnd(e.end)) - x0)
              const soft = e.glyph === '△' || e.glyph === '⚹'
              return (
                <g key={e.id}><title>{`${e.title}, ${e.subtitle}`}</title>
                  <rect className="rv-unfurl" x={x0} y={y - 5} width={w} height={10} rx={5} fill={soft ? '#df9b3f55' : ACCENT.deep} stroke={soft ? K.ember : 'none'} style={{ animationDelay: `${(0.6 + x0 / R * 0.6).toFixed(2)}s` }} />
                  <text x={Math.min(x0 + 10, R - 160)} y={y - 11} fill={K.ink} fontSize={12.5}>{e.title}</text></g>
              )
            })}
            {/* Today, and the rest of the year faded */}
            {todayX !== null ? (
              <>
                <rect x={todayX} y={48} width={R - todayX} height={H - 70} fill={K.bg} opacity={0.45} pointerEvents="none" />
                <line x1={todayX} y1={44} x2={todayX} y2={H - 24} stroke={VIOLET_HI} strokeWidth={4} opacity={0.25} filter="url(#rv-glow)" className="rv-today" />
                <line x1={todayX} y1={44} x2={todayX} y2={H - 24} stroke={VIOLET_HI} strokeDasharray="3 3" />
                <text x={todayX} y={H - 8} fill={VIOLET_HI} fontSize={10} textAnchor="middle" fontFamily={K.fMono}>Today</text>
              </>
            ) : null}
            {/* Unwrapped at the end of the line */}
            <UnwrappedCap timeline={timeline} cy={SKY_TOP + 14} />
            <text x={0} y={H - 8} fill="#7aa8d8" fontSize={10} letterSpacing={1.2} fontFamily={K.fMono}>▪ Each square is a day you wrote</text>
          </svg>
        </div>
      </section>

      <section aria-labelledby="sel-h" className="ih-card relative overflow-hidden rounded-2xl p-5"
        style={{ background: `radial-gradient(80% 90% at 100% 0%, ${ACCENT.base}1c, transparent 60%), linear-gradient(160deg,${ACCENT.deeper}22,transparent 55%), ${K.bg2}`, border: `1px solid ${ACCENT.base}33`, ['--ih-glow' as string]: `${ACCENT.base}55`, animationDelay: '0.1s' }}>
        <Stars seed={71} count={14} />
        <div key={sel.index} className="rv-swap relative grid gap-5 md:grid-cols-[1.3fr_1fr]">
          <div>
            <div className="flex items-center justify-between gap-3">
              <Kicker color={ACCENT.hi}>{monthName(sel.index)} {year}</Kicker>
              <span className="flex gap-1">
                <MonthStep label="Previous month" disabled={selected <= 1} onClick={() => setSelected(selected - 1)}>←</MonthStep>
                <MonthStep label="Next month" disabled={selected >= 12} onClick={() => setSelected(selected + 1)}>→</MonthStep>
              </span>
            </div>
            <h2 id="sel-h" style={{ margin: '8px 0 0', fontFamily: K.fSerif, fontSize: 24, fontWeight: 500, lineHeight: 1.25 }}>{sel.line}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Chip>{sel.daysWritten} {sel.daysWritten === 1 ? 'day' : 'days'} written</Chip>
              {sel.chips.map(c => <Chip key={c}>{c}</Chip>)}
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              {sel.state === 'read' || sel.state === 'ready' ? (
                <button type="button" onClick={() => openMonth(sel)} className="ih-link rounded-full px-5 py-2 text-sm" style={{ background: VIOLET, color: K.bg, boxShadow: `0 0 22px ${VIOLET}55` }}>
                  {sel.state === 'read' ? `Open ${monthName(sel.index)} look back →` : `Look back on ${monthName(sel.index)} →`}
                </button>
              ) : (
                <span style={{ fontSize: 14, color: K.inkDim }}>{sel.state === 'open' ? `Opens once ${monthName(sel.index)} ends.` : 'Still to come.'}</span>
              )}
            </div>
            <WeekPills weeks={weeksForMonth(weeks, sel)} label={`Week by week in ${monthName(sel.index)}`} className="mt-5" />
            <MonthContext month={sel} />
          </div>
          <div>
            <div style={mono(9.5)}>In the sky</div>
            <div className="mt-2">
              <SkyList events={selSky} first={false} monthStart={sel.start} />
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

function MonthStep({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick}
      className="grid h-7 w-7 place-items-center rounded-full text-sm disabled:opacity-30"
      style={{ color: K.ink, border: `1px solid ${K.line}`, background: K.bg3 }}>
      {children}
    </button>
  )
}

function UnwrappedCap({ timeline, cy }: { timeline: YearTimeline; cy: number }) {
  const { year, unwrapped } = timeline
  const ux = 972
  const label = unwrapped.state === 'waiting' ? `Opens ${shortDay(unwrapped.opensOn)}` : unwrapped.state === 'ready' ? 'Ready' : 'Read'
  return (
    <a href="/year/unwrapped" aria-label={`${year} Unwrapped: ${unwrapped.state === 'waiting' ? `opens ${shortDay(unwrapped.opensOn)}` : unwrapped.state === 'ready' ? 'ready' : 'read'}`}>
      <defs>
        <radialGradient id="unwrapped-glow">
          <stop offset="0%" stopColor={VIOLET_HI} stopOpacity={unwrapped.state === 'waiting' ? 0.55 : 0.9} />
          <stop offset="55%" stopColor={ACCENT.deep} stopOpacity={0.35} />
          <stop offset="100%" stopColor={ACCENT.deep} stopOpacity={0} />
        </radialGradient>
      </defs>
      <path className="rv-flow" d={`M${R} 196 C ${R + 20} 196, ${ux - 30} ${cy}, ${ux - 22} ${cy}`} stroke={VIOLET} fill="none" strokeDasharray="2 4" />
      <circle className="ih-breathe" cx={ux} cy={cy} r={40} fill="url(#unwrapped-glow)" />
      <circle className="rv-spin" cx={ux} cy={cy} r={22} fill="none" stroke={VIOLET_HI} strokeOpacity={0.6} strokeDasharray="2 4" />
      <circle cx={ux} cy={cy} r={15} fill={K.bg} stroke={VIOLET_HI} strokeWidth={1.4} />
      <text x={ux} y={cy + 6} fill={VIOLET_HI} fontSize={17} textAnchor="middle" fontFamily={K.fSerif}>✦</text>
      <text x={ux} y={cy + 66} fill={K.ink} fontSize={17} textAnchor="middle" fontFamily={K.fSerif}>Unwrapped</text>
      <text x={ux} y={cy + 84} fill={K.inkDim} fontSize={9.5} textAnchor="middle" fontFamily={K.fMono}>{label}</text>
    </a>
  )
}

/* ───────────────────────── List view: the almanac spine ───────────────────────── */

/** The quarters open on arrival: the asked-for month's, else the current one, else the latest that has begun. */
function initialOpenQuarters(timeline: YearTimeline, initialMonth?: number): Set<number> {
  if (initialMonth) return new Set([Math.ceil(initialMonth / 3)])
  const current = timeline.quarters.find(q => q.state === 'open')
  if (current) return new Set([current.index])
  const begun = timeline.quarters.filter(q => q.state !== 'future')
  return new Set([begun.at(-1)?.index ?? 1])
}

function ListView({ timeline, openMonth, openQuarter, initialMonth }: ViewProps) {
  const [openQuarters, setOpenQuarters] = useState<Set<number>>(() => initialOpenQuarters(timeline, initialMonth))
  // Arriving for one month: bring it into view.
  useEffect(() => {
    if (initialMonth) document.getElementById(`review-month-${initialMonth}`)?.scrollIntoView({ block: 'center' })
  }, [initialMonth])
  const { year, today, months, quarters, weeks, sky, unwrapped } = timeline
  const isThisYear = today.slice(0, 4) === String(year)
  const toggle = (index: number) => setOpenQuarters(prev => {
    const next = new Set(prev)
    if (next.has(index)) next.delete(index)
    else next.add(index)
    return next
  })
  return (
    <div className="grid gap-2">
      <div className="hidden justify-between px-1 sm:flex">
        <span style={mono(10, VIOLET)}>Your reviews</span>
        <span style={mono(10)}>The sky</span>
      </div>
      {quarters.map(q => {
        const qMonths = months.slice((q.index - 1) * 3, q.index * 3)
        const clickable = q.state === 'read' || q.state === 'ready'
        const expanded = openQuarters.has(q.index)
        const daysWritten = qMonths.reduce((n, m) => n + m.daysWritten, 0)
        const monthsReady = qMonths.filter(m => m.state === 'ready').length
        return (
          <section key={q.index} aria-label={`Q${q.index} ${year}`}>
            <div className="my-3 flex items-center gap-3">
              <button type="button" onClick={() => toggle(q.index)} aria-expanded={expanded} aria-controls={`review-q${q.index}`}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left" style={{ color: K.ink }}>
                <span aria-hidden style={{ color: K.inkDim, fontSize: 12, width: 12, display: 'inline-block', transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s ease' }}>▸</span>
                <span style={{ fontFamily: K.fSerif, fontSize: 26, lineHeight: 1 }}>Q{q.index}</span>
                <span className="min-w-0 truncate" style={mono(9.5)}>
                  {monthName(q.index * 3 - 2).slice(0, 3)} to {monthName(q.index * 3).slice(0, 3)}
                  {q.state !== 'future' ? ` · ${daysWritten} ${daysWritten === 1 ? 'day' : 'days'} written` : ''}
                  {monthsReady ? ` · ${monthsReady} ready` : ''}
                </span>
                <span aria-hidden className="h-px flex-1" style={{ background: K.line }} />
              </button>
              <button type="button" disabled={!clickable} onClick={() => openQuarter(q.index)}
                className="rounded-full px-3 py-1 disabled:cursor-default"
                style={{ ...mono(9.5, q.state === 'ready' ? K.bg : K.inkDim), background: q.state === 'ready' ? VIOLET : 'transparent', border: `1px solid ${q.state === 'ready' ? VIOLET : K.lineHi}` }}>
                {q.state === 'read' ? 'Quarter read' : q.state === 'ready' ? 'Quarter ready' : q.state === 'open' ? `Closes ${shortDay(q.end)}` : 'Not yet'}
              </button>
            </div>
            {expanded ? (
            <ol id={`review-q${q.index}`} className="relative grid gap-3 pb-2" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px sm:block" style={{ background: `linear-gradient(to bottom, ${ACCENT.base}55, ${ACCENT.base}22)` }} />
              {qMonths.map(m => {
                const events = skyForMonth(sky, m, m.index === 1)
                const clickableMonth = m.state === 'read' || m.state === 'ready'
                const isCurrent = isThisYear && m.state === 'open'
                return (
                  <li key={m.index} id={`review-month-${m.index}`} className="grid scroll-mt-24 gap-2 sm:grid-cols-[1fr_56px_1fr] sm:items-center">
                    <div className="grid gap-2">
                    <button type="button" disabled={!clickableMonth} onClick={() => openMonth(m)}
                      className="rv-month flex items-center gap-4 rounded-2xl px-4 py-3 text-left disabled:cursor-default"
                      style={{
                        background: m.state === 'ready' ? `linear-gradient(to right,${ACCENT.base}1a,transparent), ${K.bg2}` : K.bg2,
                        border: `1px ${m.state === 'open' ? 'dashed' : 'solid'} ${m.state === 'ready' ? `${ACCENT.base}66` : K.line}`,
                        opacity: m.state === 'future' ? 0.5 : 1, color: K.ink,
                      }}>
                      <span style={{ fontFamily: K.fSerif, fontSize: 22, lineHeight: 1, width: 82, flex: 'none' }}>{monthName(m.index).slice(0, 3)}</span>
                      <span className="min-w-0 flex-1" style={{ fontSize: 13.5, lineHeight: 1.5, color: K.inkDim }}>{m.line}</span>
                      {m.state === 'ready' ? <span className="whitespace-nowrap text-sm" style={{ color: VIOLET_HI }}>Read →</span>
                        : m.state === 'read' ? <span style={mono(9.5)}>Read</span> : null}
                    </button>
                    <WeekPills weeks={weeksForMonth(weeks, m)} label={`Weeks in ${monthName(m.index)}`} className="px-1" />
                    <MonthContext month={m} folded />
                    </div>
                    <div aria-hidden className="relative hidden justify-center sm:flex">
                      <span className={m.state === 'ready' ? 'rv-pulse-dot' : undefined} style={{ position: 'relative', zIndex: 1,
                        width: m.state === 'future' ? 7 : 14, height: m.state === 'future' ? 7 : 14, borderRadius: 999,
                        background: m.state === 'ready' ? VIOLET : K.bg, boxShadow: m.state === 'ready' ? `0 0 12px ${ACCENT.base}88` : 'none',
                        border: `1.5px ${m.state === 'open' ? 'dashed' : 'solid'} ${m.state === 'open' || m.state === 'future' ? INK_SOFT : VIOLET}`,
                      }} />
                    </div>
                    <SkyList events={events} first={m.index === 1} monthStart={m.start} />
                    {isCurrent ? (
                      <div className="flex items-center gap-3 sm:col-span-3">
                        <span className="h-px flex-1" style={{ background: `${ACCENT.hi}66` }} />
                        <span style={mono(10, VIOLET_HI)}>Today · {shortDay(today)}</span>
                        <span className="h-px flex-1" style={{ background: `${ACCENT.hi}66` }} />
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ol>
            ) : null}
          </section>
        )
      })}
      <Link href="/year/unwrapped" className="ih-cta mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4"
        style={{ color: K.ink, background: `radial-gradient(120% 140% at 85% 0%, ${ACCENT.deeper}44, transparent 60%), ${K.bg2}`, border: `1px solid ${K.line}` }}>
        <span>
          <span style={{ fontFamily: K.fSerif, fontSize: 20 }}>✦ your {year}, unwrapped</span>
          <span className="block" style={{ fontSize: 13, color: K.inkDim, marginTop: 2 }}>
            {unwrapped.state === 'waiting'
              ? `Opens ${shortDay(unwrapped.opensOn)} · ${unwrapped.daysToGo} ${unwrapped.daysToGo === 1 ? 'day' : 'days'} to go`
              : unwrapped.state === 'ready' ? 'January through November, ready to open.' : 'Your year’s story, to read again.'}
          </span>
        </span>
        {unwrapped.state !== 'waiting' ? <span className="text-sm" style={{ color: VIOLET_HI }}>Open <span aria-hidden className="ih-arrow">→</span></span> : null}
      </Link>
    </div>
  )
}

/** The weeks under a month: each opens that week's reflection once the week has ended. */
function WeekPills({ weeks, label, className }: { weeks: TimelineWeek[]; label: string; className?: string }) {
  const shown = weeks.filter(w => w.state !== 'future')
  if (!shown.length) return null
  const pill: CSSProperties = { fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 11.5, letterSpacing: '0.01em', padding: '5px 10px', borderRadius: 999, whiteSpace: 'nowrap' }
  return (
    <div className={className}>
      <div style={mono(9.5)}>{label}</div>
      <ul className="mt-2 flex flex-wrap gap-2" style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
        {shown.map(w => (
          <li key={w.start}>
            {w.state === 'open' ? (
              <span title="This week is still unfolding" style={{ ...pill, border: `1px dashed ${K.lineHi}`, color: INK_SOFT }}>{weekRangeLabel(w)}</span>
            ) : (
              <Link href={weekReflectionHref(w)} title={w.line ?? (w.state === 'ready' ? 'Ready to prepare' : undefined)}
                aria-label={`Week of ${weekRangeLabel(w)}: ${w.state === 'read' ? 'ready to read' : 'ready to prepare'}`}
                style={{ ...pill, display: 'inline-block', border: `1px solid ${w.state === 'ready' ? `${ACCENT.base}88` : K.lineHi}`, background: w.state === 'ready' ? `${ACCENT.base}22` : 'transparent', color: w.state === 'ready' ? VIOLET_HI : K.ink }}>
                {weekRangeLabel(w)}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function SkyList({ events, first, monthStart }: { events: TimelineSkyEvent[]; first: boolean; monthStart: string }) {
  if (!events.length) return <div className="pl-4 sm:pl-1" style={{ fontSize: 13.5, color: K.inkDim, fontStyle: 'italic' }}>A quiet sky</div>
  return (
    <ul className="grid gap-1.5 pl-4 sm:pl-1" style={{ listStyle: 'none', margin: 0 }}>
      {events.slice(0, 4).map(e => {
        const underway = first && e.start < monthStart
        const tone = e.kind === 'eclipse' ? K.ember : e.kind === 'retrograde' ? RETRO : e.personal ? (e.glyph === '△' ? K.ember : '#8466e6') : K.inkDim
        return (
          <li key={e.id} className="flex items-start gap-2.5" style={{ fontSize: 13.5 }} title={e.meaning ?? e.subtitle}>
            <span aria-hidden style={{ fontFamily: K.fSerif, fontSize: 16, width: 20, textAlign: 'center', color: tone, flex: 'none' }}>{e.glyph}</span>
            <span className="min-w-0 flex-1">
              {e.title}{e.personal ? <span style={{ color: K.inkDim, fontSize: 12 }}> · your chart</span> : null}
              {e.theme ? <span className="block" style={{ color: K.inkDim, fontSize: 12 }}>{e.theme}</span> : null}
            </span>
            <span style={mono(9.5)}>{underway ? 'under way' : shortDay(e.start)}</span>
          </li>
        )
      })}
    </ul>
  )
}

function Dot({ fill, ring }: { fill?: string; ring?: string }) {
  return <span aria-hidden style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 999, background: fill ?? 'transparent', border: ring ? `1px solid ${ring}` : 'none', marginRight: 6, flex: 'none' }} />
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 11.5, letterSpacing: '0.01em', padding: '5px 10px', borderRadius: 4, background: K.bg3, border: `1px solid ${K.line}`, color: K.inkDim }}>{children}</span>
}
